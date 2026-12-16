import type { CodeLanguage, Json } from '../../../src/types/database';
import type { UserRole } from '../../../src/types/user';

export interface CollaboratorInfo {
  userId: string;
  displayName: string;
  role: UserRole;
  color: string;
}

export interface CallPeerInfo {
  userId: string;
  displayName: string;
  role: UserRole;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
}

export interface CallJoinAck {
  ok: boolean;
  error?: string;
  remoteOnline?: boolean;
  shouldInitiate?: boolean;
  remotePeer?: CallPeerInfo;
}

export interface RtpSessionDescriptionPayload {
  sessionId: string;
  type: 'offer' | 'answer';
  sdp: string;
}

export interface RelayedRtpSessionDescriptionPayload extends RtpSessionDescriptionPayload {
  fromUserId: string;
}

export interface IceCandidatePayload {
  sessionId: string;
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export interface RelayedIceCandidatePayload extends IceCandidatePayload {
  fromUserId: string;
}

export interface CallMediaStatePayload {
  sessionId: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
}

export interface RelayedCallMediaStatePayload extends CallMediaStatePayload {
  fromUserId: string;
}

export interface ChatMessagePayload {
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

export interface ChatJoinAck {
  ok: boolean;
  error?: string;
  readOnly?: boolean;
  messages?: ChatMessagePayload[];
}

export interface ChatSendAck {
  ok: boolean;
  error?: string;
  message?: ChatMessagePayload;
}

export interface SocketNotificationPayload {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  metadata: Json;
  isRead: boolean;
  createdAt: string;
}

export interface JoinRoomAck {
  ok: boolean;
  error?: string;
  canEdit?: boolean;
  language?: CodeLanguage;
  initialSync?: number[];
  roomEpoch?: string;
  updatedAt?: string | null;
  participants?: CollaboratorInfo[];
}

export interface ServerToClientEvents {
  'yjs:sync': (payload: {
    sessionId: string;
    update: number[];
    language: CodeLanguage;
    updatedAt: string | null;
  }) => void;
  'yjs:update': (payload: { sessionId: string; update: number[] }) => void;
  'yjs:awareness': (payload: { sessionId: string; update: number[] }) => void;
  'collab:language': (payload: {
    sessionId: string;
    language: CodeLanguage;
    updatedBy: string;
  }) => void;
  'collab:presence': (payload: {
    sessionId: string;
    participants: CollaboratorInfo[];
  }) => void;
  'collab:saved': (payload: {
    sessionId: string;
    updatedAt: string;
    updatedBy: string;
  }) => void;
  'collab:error': (payload: { sessionId: string; message: string }) => void;
  'call:peer-joined': (payload: { sessionId: string; peer: CallPeerInfo }) => void;
  'call:peer-left': (payload: { sessionId: string; userId: string }) => void;
  'call:offer': (payload: RelayedRtpSessionDescriptionPayload) => void;
  'call:answer': (payload: RelayedRtpSessionDescriptionPayload) => void;
  'call:ice-candidate': (payload: RelayedIceCandidatePayload) => void;
  'call:media-state': (payload: RelayedCallMediaStatePayload) => void;
  'call:error': (payload: { sessionId: string; message: string }) => void;
  'chat:message': (payload: { sessionId: string; message: ChatMessagePayload }) => void;
  'chat:error': (payload: { sessionId: string; message: string }) => void;
  'session:ended': (payload: {
    sessionId: string;
    endedBy: string;
    completedAt: string;
  }) => void;
  'notification:new': (payload: SocketNotificationPayload) => void;
}

export interface ClientToServerEvents {
  'collab:join': (
    payload: { sessionId: string },
    callback?: (ack: JoinRoomAck) => void
  ) => void;
  'collab:leave': (payload: { sessionId: string }) => void;
  'yjs:update': (payload: { sessionId: string; update: number[] }) => void;
  'yjs:awareness': (payload: { sessionId: string; update: number[] }) => void;
  'collab:language': (payload: { sessionId: string; language: CodeLanguage }) => void;
  'collab:save_now': (payload: { sessionId: string }) => void;
  'call:join': (
    payload: {
      sessionId: string;
      audioEnabled?: boolean;
      videoEnabled?: boolean;
      screenSharing?: boolean;
    },
    callback?: (ack: CallJoinAck) => void
  ) => void;
  'call:leave': (payload: { sessionId: string }) => void;
  'call:offer': (payload: RtpSessionDescriptionPayload) => void;
  'call:answer': (payload: RtpSessionDescriptionPayload) => void;
  'call:ice-candidate': (payload: IceCandidatePayload) => void;
  'call:media-state': (payload: CallMediaStatePayload) => void;
  'chat:join': (
    payload: { sessionId: string },
    callback?: (ack: ChatJoinAck) => void
  ) => void;
  'chat:leave': (payload: { sessionId: string }) => void;
  'chat:send': (
    payload: { sessionId: string; content: string; clientMessageId?: string },
    callback?: (ack: ChatSendAck) => void
  ) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface VerifiedSocketUser {
  id: string;
  role: UserRole;
  displayName: string;
  avatarUrl: string | null;
  color: string;
  accessToken: string;
}

export interface SocketData {
  user: VerifiedSocketUser;
  joinedSessionId?: string;
  canEdit?: boolean;
  inCallSessionId?: string;
  chatSessionId?: string;
  chatReadOnly?: boolean;
  chatCounterpartId?: string;
  chatSessionTitle?: string;
}
