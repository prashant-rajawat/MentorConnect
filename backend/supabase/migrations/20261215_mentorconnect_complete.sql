-- MentorConnect Phases 7-10 Idempotent Schema Migration
-- Preserves all existing tables:
--   profiles, mentorship_sessions, session_participants, session_messages, session_code
-- Run this script once in the Supabase SQL Editor.

-- 1. Extend public.profiles with optional mentor discovery & experience fields
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS headline text,
  ADD COLUMN IF NOT EXISTS expertise text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS years_experience integer,
  ADD COLUMN IF NOT EXISTS availability_notes text,
  ADD COLUMN IF NOT EXISTS is_discoverable boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_years_experience_non_negative'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_years_experience_non_negative
      CHECK (years_experience IS NULL OR (years_experience >= 0 AND years_experience <= 80));
  END IF;
END $$;

-- 2. Extend public.mentorship_sessions with completion audit metadata
ALTER TABLE public.mentorship_sessions
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS ended_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 3. Mentorship connection requests (Phase 7)
CREATE TABLE IF NOT EXISTS public.mentorship_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mentor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  response_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentorship_requests_no_self CHECK (student_id <> mentor_id)
);

CREATE INDEX IF NOT EXISTS idx_mentorship_requests_mentor
  ON public.mentorship_requests (mentor_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mentorship_requests_student
  ON public.mentorship_requests (student_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_mentorship_requests_active_pending
  ON public.mentorship_requests (student_id, mentor_id)
  WHERE status = 'pending';

ALTER TABLE public.mentorship_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mentorship_requests_select_participants" ON public.mentorship_requests;
CREATE POLICY "mentorship_requests_select_participants"
  ON public.mentorship_requests
  FOR SELECT
  TO authenticated
  USING (auth.uid() = student_id OR auth.uid() = mentor_id);

DROP POLICY IF EXISTS "mentorship_requests_insert_student" ON public.mentorship_requests;
CREATE POLICY "mentorship_requests_insert_student"
  ON public.mentorship_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = student_id
    AND student_id <> mentor_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = mentor_id AND p.role = 'mentor'
    )
  );

DROP POLICY IF EXISTS "mentorship_requests_update_student_cancel" ON public.mentorship_requests;
CREATE POLICY "mentorship_requests_update_student_cancel"
  ON public.mentorship_requests
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = student_id AND status = 'pending')
  WITH CHECK (auth.uid() = student_id AND status = 'cancelled');

DROP POLICY IF EXISTS "mentorship_requests_update_mentor_decide" ON public.mentorship_requests;
CREATE POLICY "mentorship_requests_update_mentor_decide"
  ON public.mentorship_requests
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = mentor_id AND status = 'pending')
  WITH CHECK (auth.uid() = mentor_id AND status IN ('accepted', 'rejected'));

-- 4. Post-session feedback & ratings (Phase 8)
CREATE TABLE IF NOT EXISTS public.session_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.mentorship_sessions(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_feedback_no_self CHECK (reviewer_id <> reviewee_id),
  CONSTRAINT session_feedback_one_per_reviewer UNIQUE (session_id, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_session_feedback_reviewee
  ON public.session_feedback (reviewee_id, created_at DESC);

ALTER TABLE public.session_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "session_feedback_select_participants" ON public.session_feedback;
CREATE POLICY "session_feedback_select_participants"
  ON public.session_feedback
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = reviewer_id
    OR auth.uid() = reviewee_id
  );

DROP POLICY IF EXISTS "session_feedback_insert_participant" ON public.session_feedback;
CREATE POLICY "session_feedback_insert_participant"
  ON public.session_feedback
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = reviewer_id
    AND EXISTS (
      SELECT 1
      FROM public.mentorship_sessions s
      WHERE s.id = session_id
        AND lower(s.status) = 'completed'
        AND (
          (s.student_id = auth.uid() AND s.mentor_id = reviewee_id)
          OR
          (s.mentor_id = auth.uid() AND s.student_id = reviewee_id)
        )
    )
  );

-- 5. In-app notifications (Phase 9)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read)
  WHERE is_read = false;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_insert_own" ON public.notifications;
CREATE POLICY "notifications_insert_own"
  ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON public.notifications;
CREATE POLICY "notifications_delete_own"
  ON public.notifications
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Validated SECURITY DEFINER helper so authorized participants can notify their counterpart
CREATE OR REPLACE FUNCTION public.emit_mentorship_notification(
  p_recipient_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_link text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS public.notifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_allowed boolean := false;
  v_row public.notifications;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_recipient_id = v_actor THEN
    v_allowed := true;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.mentorship_sessions s
      WHERE (s.mentor_id = v_actor AND s.student_id = p_recipient_id)
         OR (s.student_id = v_actor AND s.mentor_id = p_recipient_id)
      UNION ALL
      SELECT 1 FROM public.mentorship_requests r
      WHERE (r.mentor_id = v_actor AND r.student_id = p_recipient_id)
         OR (r.student_id = v_actor AND r.mentor_id = p_recipient_id)
    ) INTO v_allowed;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Not authorized to send notifications to this user';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, link, metadata)
  VALUES (p_recipient_id, p_type, p_title, p_body, p_link, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.emit_mentorship_notification(uuid, text, text, text, text, jsonb) TO authenticated;

-- 6. Supabase Storage bucket & RLS policies for user profile avatars (Phase 10)
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_owner_insert" ON storage.objects;
CREATE POLICY "avatars_owner_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "avatars_owner_update" ON storage.objects;
CREATE POLICY "avatars_owner_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "avatars_owner_delete" ON storage.objects;
CREATE POLICY "avatars_owner_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
