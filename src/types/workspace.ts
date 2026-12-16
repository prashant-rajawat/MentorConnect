import type { CodeLanguage, Json } from './database';
import type { UserRole } from './user';

export interface SessionMessage {
  id: string;
  sessionId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderAvatarUrl: string | null;
  messageType: string;
  content: string;
  metadata: Json | null;
  createdAt: string;
  clientMessageId?: string;
}

export type ChatConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'read_only'
  | 'error';

export interface SessionCodeState {
  sessionId: string;
  language: CodeLanguage;
  code: string;
  updatedBy: string | null;
  updatedAt: string;
}

export type CollaborationStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'read_only'
  | 'error';

export interface CollaboratorInfo {
  userId: string;
  displayName: string;
  role: UserRole;
  color: string;
}

export interface RemoteCursorState {
  clientId: number;
  userId?: string;
  displayName: string;
  role?: UserRole;
  color: string;
}

export type CallStatus =
  | 'idle'
  | 'requesting_media'
  | 'waiting_for_peer'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface MediaStateSnapshot {
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  hasAudioDevice: boolean;
  hasVideoDevice: boolean;
}

export interface RemotePeerState {
  userId: string;
  displayName: string;
  role: UserRole;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
}

export interface RtcIceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface RtcConfigResponse {
  iceServers: RtcIceServerConfig[];
  stunConfigured: boolean;
  turnConfigured: boolean;
}

export type NotificationType =
  | 'mentorship_request'
  | 'request_accepted'
  | 'request_rejected'
  | 'session_scheduled'
  | 'session_rescheduled'
  | 'session_cancelled'
  | 'session_reminder'
  | 'chat_message'
  | 'session_completed'
  | 'feedback_received';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType | string;
  title: string;
  body: string;
  link: string | null;
  metadata: Json;
  isRead: boolean;
  createdAt: string;
}

export interface CodeExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  executionTimeMs?: number;
}
