import { Router } from 'express';
import type { Database, MentorshipRequestStatus } from '../../../src/types/database';
import {
  authenticateUserClient,
  CORE_PROFILE_SELECT,
  dispatchNotification,
  EXTENDED_PROFILE_SELECT,
  isMissingRelationOrColumnError,
  UUID_PATTERN,
} from '../lib/supabaseHelpers';

export const mentorsRouter = Router();
export const mentorshipRequestsRouter = Router();

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

function mapPublicProfile(row: ProfileRow) {
  return {
    id: row.id,
    role: row.role,
    displayName: row.display_name || 'Mentor',
    bio: row.bio ?? '',
    avatarUrl: row.avatar_url ?? null,
    timezone: row.timezone ?? 'UTC',
    skills: row.skills ?? [],
    headline: row.headline ?? '',
    expertise: row.expertise ?? [],
    yearsExperience: typeof row.years_experience === 'number' ? row.years_experience : null,
    availabilityNotes: row.availability_notes ?? '',
    isDiscoverable: row.is_discoverable !== false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function migrationRequiredResponse(res: import('express').Response, feature: string) {
  res.status(503).json({
    code: 'MIGRATION_REQUIRED',
    migrationFile: 'backend/supabase/migrations/20261215_mentorconnect_complete.sql',
    error: `${feature} requires applying the latest Supabase database migration (backend/supabase/migrations/20261215_mentorconnect_complete.sql).`,
  });
}

mentorsRouter.get('/', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const expertiseFilter =
    typeof req.query.expertise === 'string' ? req.query.expertise.trim().toLowerCase() : '';
  const minExperienceRaw =
    typeof req.query.minExperience === 'string' ? Number(req.query.minExperience) : NaN;
  const minExperience = Number.isFinite(minExperienceRaw) && minExperienceRaw >= 0 ? minExperienceRaw : null;

  let rows: ProfileRow[] = [];
  const extendedRes = await auth.client
    .from('profiles')
    .select(EXTENDED_PROFILE_SELECT)
    .eq('role', 'mentor')
    .order('display_name', { ascending: true });

  if (extendedRes.error && isMissingRelationOrColumnError(extendedRes.error)) {
    const coreRes = await auth.client
      .from('profiles')
      .select(CORE_PROFILE_SELECT)
      .eq('role', 'mentor')
      .order('display_name', { ascending: true });

    if (coreRes.error) {
      res.status(500).json({ error: coreRes.error.message });
      return;
    }
    rows = (coreRes.data ?? []) as ProfileRow[];
  } else if (extendedRes.error) {
    res.status(500).json({ error: extendedRes.error.message });
    return;
  } else {
    rows = (extendedRes.data ?? []) as ProfileRow[];
  }

  const mapped = rows
    .map(mapPublicProfile)
    .filter((mentor) => mentor.isDiscoverable)
    .filter((mentor) => {
      if (q) {
        const haystack = [
          mentor.displayName,
          mentor.headline,
          mentor.bio,
          ...mentor.skills,
          ...mentor.expertise,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (expertiseFilter) {
        const expMatch = [...mentor.expertise, ...mentor.skills].some((item) =>
          item.toLowerCase().includes(expertiseFilter)
        );
        if (!expMatch) return false;
      }

      if (minExperience !== null) {
        if (mentor.yearsExperience === null || mentor.yearsExperience < minExperience) {
          return false;
        }
      }

      return true;
    });

  res.json({ mentors: mapped });
});

mentorsRouter.get('/:mentorId', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { mentorId } = req.params;
  if (!mentorId || !UUID_PATTERN.test(mentorId)) {
    res.status(400).json({ error: 'Invalid mentor profile ID.' });
    return;
  }

  let profileRow: ProfileRow | null = null;
  const extendedRes = await auth.client
    .from('profiles')
    .select(EXTENDED_PROFILE_SELECT)
    .eq('id', mentorId)
    .eq('role', 'mentor')
    .maybeSingle();

  if (extendedRes.error && isMissingRelationOrColumnError(extendedRes.error)) {
    const coreRes = await auth.client
      .from('profiles')
      .select(CORE_PROFILE_SELECT)
      .eq('id', mentorId)
      .eq('role', 'mentor')
      .maybeSingle();

    if (coreRes.error) {
      res.status(500).json({ error: coreRes.error.message });
      return;
    }
    profileRow = (coreRes.data as ProfileRow | null) ?? null;
  } else if (extendedRes.error) {
    res.status(500).json({ error: extendedRes.error.message });
    return;
  } else {
    profileRow = (extendedRes.data as ProfileRow | null) ?? null;
  }

  if (!profileRow) {
    res.status(404).json({ error: 'Mentor profile not found.' });
    return;
  }

  const mentor = mapPublicProfile(profileRow);

  // Only expose real connection request status for the authenticated viewer (never fabricate ratings)
  let existingRequest = null;
  const reqRes = await auth.client
    .from('mentorship_requests')
    .select('id, student_id, mentor_id, message, status, response_note, created_at, updated_at')
    .eq('mentor_id', mentorId)
    .eq('student_id', auth.userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!reqRes.error && reqRes.data) {
    existingRequest = {
      id: reqRes.data.id,
      studentId: reqRes.data.student_id,
      mentorId: reqRes.data.mentor_id,
      message: reqRes.data.message,
      status: reqRes.data.status,
      responseNote: reqRes.data.response_note,
      createdAt: reqRes.data.created_at,
      updatedAt: reqRes.data.updated_at,
    };
  }

  res.json({
    mentor,
    existingRequest,
  });
});

mentorshipRequestsRouter.get('/', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { data, error } = await auth.client
    .from('mentorship_requests')
    .select('id, student_id, mentor_id, message, status, response_note, created_at, updated_at')
    .or(`student_id.eq.${auth.userId},mentor_id.eq.${auth.userId}`)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingRelationOrColumnError(error)) {
      migrationRequiredResponse(res, 'Mentorship requests');
      return;
    }
    res.status(500).json({ error: error.message });
    return;
  }

  const rows = data ?? [];
  const profileIds = Array.from(
    new Set(rows.flatMap((row) => [row.student_id, row.mentor_id]))
  );

  const profilesById = new Map<string, ReturnType<typeof mapPublicProfile>>();
  if (profileIds.length > 0) {
    const extRes = await auth.client
      .from('profiles')
      .select(EXTENDED_PROFILE_SELECT)
      .in('id', profileIds);

    let profileRows: ProfileRow[] = [];
    if (extRes.error && isMissingRelationOrColumnError(extRes.error)) {
      const coreRes = await auth.client
        .from('profiles')
        .select(CORE_PROFILE_SELECT)
        .in('id', profileIds);
      profileRows = (coreRes.data ?? []) as ProfileRow[];
    } else {
      profileRows = (extRes.data ?? []) as ProfileRow[];
    }

    for (const p of profileRows) {
      profilesById.set(p.id, mapPublicProfile(p));
    }
  }

  res.json({
    requests: rows.map((row) => ({
      id: row.id,
      studentId: row.student_id,
      mentorId: row.mentor_id,
      message: row.message,
      status: row.status,
      responseNote: row.response_note,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      student: profilesById.get(row.student_id) ?? null,
      mentor: profilesById.get(row.mentor_id) ?? null,
    })),
  });
});

mentorshipRequestsRouter.post('/', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  if (auth.role !== 'student') {
    res.status(403).json({ error: 'Only student accounts can send mentorship connection requests.' });
    return;
  }

  const mentorId = typeof req.body?.mentorId === 'string' ? req.body.mentorId.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (!mentorId || !UUID_PATTERN.test(mentorId)) {
    res.status(400).json({ error: 'Valid mentor ID is required.' });
    return;
  }

  if (mentorId === auth.userId) {
    res.status(400).json({ error: 'You cannot send a mentorship request to yourself.' });
    return;
  }

  if (message.length > 1000) {
    res.status(400).json({ error: 'Request message must be 1000 characters or fewer.' });
    return;
  }

  const { data: mentorRow, error: mentorLookupError } = await auth.client
    .from('profiles')
    .select('id, role, display_name')
    .eq('id', mentorId)
    .maybeSingle();

  if (mentorLookupError || !mentorRow || mentorRow.role !== 'mentor') {
    res.status(404).json({ error: 'Target mentor account was not found.' });
    return;
  }

  const { data: existingPending, error: pendingErr } = await auth.client
    .from('mentorship_requests')
    .select('id, status')
    .eq('student_id', auth.userId)
    .eq('mentor_id', mentorId)
    .in('status', ['pending', 'accepted'])
    .maybeSingle();

  if (pendingErr && isMissingRelationOrColumnError(pendingErr)) {
    migrationRequiredResponse(res, 'Mentorship requests');
    return;
  }

  if (existingPending) {
    res.status(409).json({
      error:
        existingPending.status === 'accepted'
          ? 'You are already connected with this mentor.'
          : 'You already have a pending mentorship request with this mentor.',
    });
    return;
  }

  const { data: created, error: insertError } = await auth.client
    .from('mentorship_requests')
    .insert({
      student_id: auth.userId,
      mentor_id: mentorId,
      message,
      status: 'pending',
    })
    .select('id, student_id, mentor_id, message, status, response_note, created_at, updated_at')
    .single();

  if (insertError) {
    if (isMissingRelationOrColumnError(insertError)) {
      migrationRequiredResponse(res, 'Mentorship requests');
      return;
    }
    res.status(400).json({ error: insertError.message });
    return;
  }

  void dispatchNotification({
    client: auth.client,
    recipientId: mentorId,
    type: 'mentorship_request',
    title: `New mentorship request from ${auth.displayName}`,
    body: message
      ? message.slice(0, 140)
      : `${auth.displayName} requested to connect with you for 1-on-1 mentorship.`,
    link: '/mentor',
    metadata: { requestId: created.id, studentId: auth.userId },
  });

  res.status(201).json({
    request: {
      id: created.id,
      studentId: created.student_id,
      mentorId: created.mentor_id,
      message: created.message,
      status: created.status,
      responseNote: created.response_note,
      createdAt: created.created_at,
      updatedAt: created.updated_at,
    },
  });
});

mentorshipRequestsRouter.patch('/:requestId', async (req, res) => {
  const auth = await authenticateUserClient(req, res);
  if (!auth) return;

  const { requestId } = req.params;
  if (!requestId || !UUID_PATTERN.test(requestId)) {
    res.status(400).json({ error: 'Invalid mentorship request ID.' });
    return;
  }

  const nextStatus = req.body?.status as MentorshipRequestStatus | undefined;
  const responseNote =
    typeof req.body?.responseNote === 'string' ? req.body.responseNote.trim().slice(0, 600) : null;

  if (!nextStatus || !['accepted', 'rejected', 'cancelled'].includes(nextStatus)) {
    res.status(400).json({ error: 'Status must be accepted, rejected, or cancelled.' });
    return;
  }

  const { data: existing, error: fetchErr } = await auth.client
    .from('mentorship_requests')
    .select('id, student_id, mentor_id, status')
    .eq('id', requestId)
    .maybeSingle();

  if (fetchErr) {
    if (isMissingRelationOrColumnError(fetchErr)) {
      migrationRequiredResponse(res, 'Mentorship requests');
      return;
    }
    res.status(500).json({ error: fetchErr.message });
    return;
  }

  if (!existing) {
    res.status(404).json({ error: 'Mentorship request not found.' });
    return;
  }

  if (existing.status !== 'pending') {
    res.status(400).json({ error: `This request has already been ${existing.status}.` });
    return;
  }

  if (nextStatus === 'cancelled') {
    if (existing.student_id !== auth.userId) {
      res.status(403).json({ error: 'Only the requesting student can cancel a pending request.' });
      return;
    }
  } else if (existing.mentor_id !== auth.userId) {
    res.status(403).json({ error: 'Only the assigned mentor can accept or reject this request.' });
    return;
  }

  const { data: updated, error: updateErr } = await auth.client
    .from('mentorship_requests')
    .update({
      status: nextStatus,
      response_note: responseNote,
      updated_at: new Date().toISOString(),
    })
    .eq('id', requestId)
    .select('id, student_id, mentor_id, message, status, response_note, created_at, updated_at')
    .single();

  if (updateErr || !updated) {
    res.status(400).json({ error: updateErr?.message ?? 'Unable to update mentorship request.' });
    return;
  }

  if (nextStatus === 'accepted' || nextStatus === 'rejected') {
    void dispatchNotification({
      client: auth.client,
      recipientId: updated.student_id,
      type: nextStatus === 'accepted' ? 'request_accepted' : 'request_rejected',
      title:
        nextStatus === 'accepted'
          ? `${auth.displayName} accepted your mentorship request`
          : `${auth.displayName} declined your mentorship request`,
      body:
        responseNote ||
        (nextStatus === 'accepted'
          ? 'You are now connected and can be scheduled for 1-on-1 sessions.'
          : 'Feel free to explore other mentors matching your learning goals.'),
      link: '/mentors',
      metadata: { requestId: updated.id, mentorId: updated.mentor_id },
    });
  }

  res.json({
    request: {
      id: updated.id,
      studentId: updated.student_id,
      mentorId: updated.mentor_id,
      message: updated.message,
      status: updated.status,
      responseNote: updated.response_note,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    },
  });
});
