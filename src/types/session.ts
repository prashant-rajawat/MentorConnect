import type { MentorshipRequestStatus } from './database';
import type { UserProfile, UserRole } from './user';

export interface MentorshipSession {
  id: string;
  mentorId: string;
  studentId: string;
  title: string;
  description: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: string;
  completedAt?: string | null;
  endedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  mentor: UserProfile | null;
  student: UserProfile | null;
}

export interface CreateSessionInput {
  studentId: string;
  title: string;
  description: string;
  scheduledStart: string;
  scheduledEnd: string;
}

export interface UpdateSessionInput {
  studentId?: string;
  title: string;
  description: string;
  scheduledStart: string;
  scheduledEnd: string;
}

export interface SessionScheduleFormValues {
  studentId: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface SessionJoinValidationResult {
  allowed: boolean;
  canJoinActive: boolean;
  readOnly: boolean;
  reason?: string;
  participantRole?: UserRole;
  status?: string;
}

export interface SessionParticipant {
  id: string;
  sessionId: string;
  userId: string;
  participantRole: UserRole;
  joinedAt: string | null;
  leftAt: string | null;
  createdAt: string;
  profile?: UserProfile | null;
}

export interface MentorshipRequest {
  id: string;
  studentId: string;
  mentorId: string;
  message: string;
  status: MentorshipRequestStatus;
  responseNote: string | null;
  createdAt: string;
  updatedAt: string;
  student?: UserProfile | null;
  mentor?: UserProfile | null;
}

export interface SessionFeedback {
  id: string;
  sessionId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string;
  createdAt: string;
  reviewer?: UserProfile | null;
  sessionTitle?: string;
}
