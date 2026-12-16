import { useEffect, useState, type FormEvent } from 'react';
import {
  combineLocalDateAndTimeToIso,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from '../../lib/utils';
import {
  validateSessionScheduleFormFields,
  type ValidationErrors,
} from '../../lib/validation';
import { profileService } from '../../services/profileService';
import type {
  CreateSessionInput,
  MentorshipSession,
  SessionScheduleFormValues,
  UpdateSessionInput,
} from '../../types/session';
import type { UserProfile } from '../../types/user';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

interface ScheduleSessionModalProps {
  open: boolean;
  onClose: () => void;
  onSchedule: (input: CreateSessionInput) => Promise<unknown>;
  initialSession?: MentorshipSession | null;
  preselectedStudentId?: string;
  onUpdate?: (sessionId: string, input: UpdateSessionInput) => Promise<unknown>;
}

function getDefaultScheduleValues(defaultStudentId = ''): SessionScheduleFormValues {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  // If advancing 1h rolled into tomorrow for start or end, anchor cleanly at 09:00-10:00 tomorrow
  if (toLocalDateInputValue(start) !== toLocalDateInputValue(end)) {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return {
      studentId: defaultStudentId,
      title: '',
      description: '',
      date: toLocalDateInputValue(tomorrow),
      startTime: '09:00',
      endTime: '10:00',
    };
  }

  return {
    studentId: defaultStudentId,
    title: '',
    description: '',
    date: toLocalDateInputValue(start),
    startTime: toLocalTimeInputValue(start),
    endTime: toLocalTimeInputValue(end),
  };
}

function getEditScheduleValues(session: MentorshipSession): SessionScheduleFormValues {
  return {
    studentId: session.studentId,
    title: session.title,
    description: session.description,
    date: toLocalDateInputValue(session.scheduledStart),
    startTime: toLocalTimeInputValue(session.scheduledStart),
    endTime: toLocalTimeInputValue(session.scheduledEnd),
  };
}

export function ScheduleSessionModal({
  open,
  onClose,
  onSchedule,
  initialSession = null,
  preselectedStudentId,
  onUpdate,
}: ScheduleSessionModalProps) {
  const isEditing = Boolean(initialSession);

  const [students, setStudents] = useState<UserProfile[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentsError, setStudentsError] = useState<string | null>(null);

  const [form, setForm] = useState<SessionScheduleFormValues>(() =>
    initialSession
      ? getEditScheduleValues(initialSession)
      : getDefaultScheduleValues(preselectedStudentId ?? '')
  );
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setErrors({});
    setSubmitError(null);

    if (initialSession) {
      setForm(getEditScheduleValues(initialSession));
    } else {
      setForm(getDefaultScheduleValues(preselectedStudentId ?? ''));
    }

    let active = true;
    setLoadingStudents(true);
    setStudentsError(null);

    profileService
      .listStudentProfiles()
      .then((list) => {
        if (!active) return;
        setStudents(list);
        if (!initialSession && list.length > 0) {
          setForm((prev) => ({
            ...prev,
            studentId: preselectedStudentId || prev.studentId || list[0].id,
          }));
        }
      })
      .catch((err) => {
        if (!active) return;
        setStudentsError(err instanceof Error ? err.message : 'Unable to load student list.');
      })
      .finally(() => {
        if (active) setLoadingStudents(false);
      });

    return () => {
      active = false;
    };
  }, [open, initialSession, preselectedStudentId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const validationErrors = validateSessionScheduleFormFields(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const scheduledStart = combineLocalDateAndTimeToIso(form.date, form.startTime);
    const scheduledEnd = combineLocalDateAndTimeToIso(form.date, form.endTime);
    if (!scheduledStart || !scheduledEnd) {
      setErrors({ date: 'Enter a valid date and time range.' });
      return;
    }

    setSubmitting(true);
    try {
      if (initialSession && onUpdate) {
        await onUpdate(initialSession.id, {
          studentId: form.studentId,
          title: form.title,
          description: form.description,
          scheduledStart,
          scheduledEnd,
        });
      } else {
        await onSchedule({
          studentId: form.studentId,
          title: form.title,
          description: form.description,
          scheduledStart,
          scheduledEnd,
        });
      }
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : isEditing
            ? 'Unable to update session.'
            : 'Unable to schedule session.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit & Reschedule Session' : 'Schedule Mentorship Session'}
      description={
        isEditing
          ? 'Update session details, assigned student, date, or time window.'
          : 'Assign an existing student and configure the session date and time window.'
      }
    >
      {submitError ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {submitError}
        </div>
      ) : null}

      {studentsError ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {studentsError}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="session-title">Session title</Label>
          <Input
            id="session-title"
            placeholder="e.g., JavaScript Async Patterns Review"
            value={form.title}
            hasError={Boolean(errors.title)}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, title: e.target.value }));
              if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
            }}
          />
          {errors.title ? <p className="text-xs text-red-600">{errors.title}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="student-select">Assign student</Label>
          {loadingStudents ? (
            <div className="h-10 rounded-lg bg-slate-100 animate-pulse" />
          ) : students.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              No student profiles found yet. A student must register first before being assigned to
              a session.
            </p>
          ) : (
            <select
              id="student-select"
              value={form.studentId}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, studentId: e.target.value }));
                if (errors.studentId) setErrors((prev) => ({ ...prev, studentId: undefined }));
              }}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <option value="">Select a student...</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.displayName} ({student.timezone})
                </option>
              ))}
            </select>
          )}
          {errors.studentId ? <p className="text-xs text-red-600">{errors.studentId}</p> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="session-date">Date</Label>
            <Input
              id="session-date"
              type="date"
              value={form.date}
              hasError={Boolean(errors.date)}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, date: e.target.value }));
                if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
              }}
            />
            {errors.date ? <p className="text-xs text-red-600">{errors.date}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-start-time">Start time</Label>
            <Input
              id="session-start-time"
              type="time"
              value={form.startTime}
              hasError={Boolean(errors.startTime)}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, startTime: e.target.value }));
                if (errors.startTime || errors.endTime) {
                  setErrors((prev) => ({ ...prev, startTime: undefined, endTime: undefined }));
                }
              }}
            />
            {errors.startTime ? <p className="text-xs text-red-600">{errors.startTime}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-end-time">End time</Label>
            <Input
              id="session-end-time"
              type="time"
              value={form.endTime}
              hasError={Boolean(errors.endTime)}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, endTime: e.target.value }));
                if (errors.endTime) setErrors((prev) => ({ ...prev, endTime: undefined }));
              }}
            />
            {errors.endTime ? <p className="text-xs text-red-600">{errors.endTime}</p> : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="session-description">Description / agenda</Label>
          <Textarea
            id="session-description"
            placeholder="Outline topics, code files, or objectives for this 1-on-1."
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={submitting || loadingStudents || (!isEditing && students.length === 0)}
          >
            {submitting
              ? isEditing
                ? 'Saving...'
                : 'Scheduling...'
              : isEditing
                ? 'Save Changes'
                : 'Confirm Session'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
