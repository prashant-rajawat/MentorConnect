import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
} from 'y-protocols/awareness';
import * as Y from 'yjs';
import type { JoinRoomAck } from '../../backend/src/realtime/socketContracts';
import type { CodeLanguage } from '../types/database';
import type { UserRole } from '../types/user';
import type {
  CollaborationStatus,
  CollaboratorInfo,
  RemoteCursorState,
} from '../types/workspace';
import {
  acquireSessionSocket,
  getCollaborationSocketUrl,
  releaseSessionSocket,
  type AppSocket,
} from './socketService';

export { getCollaborationSocketUrl };

export interface CollaborationCallbacks {
  onStatusChange?: (status: CollaborationStatus) => void;
  onLanguageChange?: (language: CodeLanguage) => void;
  onParticipantsChange?: (participants: CollaboratorInfo[]) => void;
  onAwarenessChange?: (remoteCursors: RemoteCursorState[]) => void;
  onSaved?: (updatedAt: string) => void;
  onError?: (message: string | null) => void;
  onReady?: (state: {
    canEdit: boolean;
    language: CodeLanguage;
    updatedAt: string | null;
  }) => void;
}

export interface CreateCollaborationSessionParams {
  sessionId: string;
  userId: string;
  displayName: string;
  role: UserRole;
  accessToken: string;
  callbacks?: CollaborationCallbacks;
}

export interface CollaborationSessionController {
  readonly ydoc: Y.Doc;
  readonly yText: Y.Text;
  readonly awareness: Awareness;
  setLanguage: (language: CodeLanguage) => void;
  saveNow: () => void;
  reconnect: () => void;
  destroy: () => void;
}

function getUserCursorColor(role: UserRole): string {
  return role === 'mentor' ? '#1D4ED8' : '#0D9488';
}

function extractRemoteCursors(awareness: Awareness): RemoteCursorState[] {
  const localClientId = awareness.clientID;
  const cursors: RemoteCursorState[] = [];

  awareness.getStates().forEach((state, clientId) => {
    if (clientId === localClientId) return;
    const userState = (state as { user?: Record<string, unknown> } | null)?.user;
    if (!userState || typeof userState.name !== 'string') return;

    cursors.push({
      clientId,
      userId: typeof userState.userId === 'string' ? userState.userId : undefined,
      displayName: userState.name,
      role:
        userState.role === 'mentor' || userState.role === 'student'
          ? userState.role
          : undefined,
      color: typeof userState.color === 'string' ? userState.color : '#2563EB',
    });
  });

  return cursors;
}

export function createCollaborationSession(
  params: CreateCollaborationSessionParams
): CollaborationSessionController {
  const { sessionId, userId, displayName, role, accessToken, callbacks } = params;

  const ydoc = new Y.Doc();
  const yText = ydoc.getText('code');
  const awareness = new Awareness(ydoc);

  let destroyed = false;
  let canEdit = false;
  let hasJoinedOnce = false;
  let hasPendingOfflineUpdates = false;
  let lastRoomEpoch: string | null = null;
  let currentLanguage: CodeLanguage = 'javascript';

  const localColor = getUserCursorColor(role);
  awareness.setLocalStateField('user', {
    userId,
    name: displayName,
    role,
    color: localColor,
  });

  const socket: AppSocket = acquireSessionSocket(sessionId, userId, accessToken);

  function setStatus(status: CollaborationStatus) {
    if (!destroyed) {
      callbacks?.onStatusChange?.(status);
    }
  }

  function joinRoom() {
    if (destroyed) return;
    setStatus(hasJoinedOnce ? 'reconnecting' : 'connecting');

    socket.emit('collab:join', { sessionId }, (ack: JoinRoomAck) => {
      if (destroyed) return;

      if (!ack || !ack.ok) {
        setStatus('error');
        callbacks?.onError?.(
          ack?.error ?? 'Unable to join collaborative coding session.'
        );
        return;
      }

      callbacks?.onError?.(null);
      canEdit = Boolean(ack.canEdit);
      currentLanguage = ack.language === 'python' ? 'python' : 'javascript';

      if (Array.isArray(ack.initialSync) && ack.initialSync.length > 0) {
        const roomReloaded =
          lastRoomEpoch !== null &&
          typeof ack.roomEpoch === 'string' &&
          ack.roomEpoch !== lastRoomEpoch;

        // Explicit 'remote-socket' origin prevents echoing server hydration back to Socket.IO
        if (roomReloaded) {
          ydoc.transact(() => {
            if (yText.length > 0) {
              yText.delete(0, yText.length);
            }
          }, 'remote-socket');
        }
        Y.applyUpdate(ydoc, new Uint8Array(ack.initialSync), 'remote-socket');
      }

      if (typeof ack.roomEpoch === 'string') {
        lastRoomEpoch = ack.roomEpoch;
      }

      if (hasJoinedOnce && hasPendingOfflineUpdates && canEdit && socket.connected) {
        const mergedUpdate = Array.from(Y.encodeStateAsUpdate(ydoc));
        socket.emit('yjs:update', { sessionId, update: mergedUpdate });
        hasPendingOfflineUpdates = false;
      }

      hasJoinedOnce = true;

      if (socket.connected) {
        const localAwareness = Array.from(
          encodeAwarenessUpdate(awareness, [ydoc.clientID])
        );
        socket.emit('yjs:awareness', { sessionId, update: localAwareness });
      }

      setStatus(canEdit ? 'connected' : 'read_only');
      callbacks?.onLanguageChange?.(currentLanguage);
      callbacks?.onParticipantsChange?.(ack.participants ?? []);
      callbacks?.onAwarenessChange?.(extractRemoteCursors(awareness));
      callbacks?.onReady?.({
        canEdit,
        language: currentLanguage,
        updatedAt: ack.updatedAt ?? null,
      });
    });
  }

  const handleYDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (destroyed) return;
    // Prevent infinite sync loops between remote Socket.IO updates / Supabase hydration and local edits
    if (origin === 'remote-socket' || origin === 'supabase-hydrate') {
      return;
    }

    if (!canEdit) {
      return;
    }

    if (socket.connected) {
      socket.emit('yjs:update', {
        sessionId,
        update: Array.from(update),
      });
    } else {
      hasPendingOfflineUpdates = true;
    }
  };

  const handleAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown
  ) => {
    if (destroyed) return;
    callbacks?.onAwarenessChange?.(extractRemoteCursors(awareness));

    if (origin === 'remote-awareness') {
      return;
    }

    const changedClients = changes.added.concat(changes.updated).concat(changes.removed);
    if (changedClients.length === 0 || !socket.connected) {
      return;
    }

    const encoded = Array.from(encodeAwarenessUpdate(awareness, changedClients));
    socket.emit('yjs:awareness', {
      sessionId,
      update: encoded,
    });
  };

  const handleSocketConnect = () => {
    joinRoom();
  };

  const handleReconnectAttempt = () => {
    if (!destroyed) {
      setStatus('reconnecting');
    }
  };

  const handleSocketDisconnect = () => {
    if (!destroyed) {
      setStatus('disconnected');
    }
  };

  const handleSocketConnectError = (err: Error) => {
    if (!destroyed) {
      setStatus('error');
      callbacks?.onError?.(
        err instanceof Error
          ? err.message
          : 'Unable to establish real-time collaboration connection.'
      );
    }
  };

  const handleYjsSync = (payload: {
    sessionId: string;
    update: number[];
    language: CodeLanguage;
    updatedAt: string | null;
  }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    Y.applyUpdate(ydoc, new Uint8Array(payload.update), 'remote-socket');
    const nextLang: CodeLanguage = payload.language === 'python' ? 'python' : 'javascript';
    currentLanguage = nextLang;
    callbacks?.onLanguageChange?.(nextLang);
  };

  const handleYjsUpdate = (payload: { sessionId: string; update: number[] }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    Y.applyUpdate(ydoc, new Uint8Array(payload.update), 'remote-socket');
  };

  const handleYjsAwareness = (payload: { sessionId: string; update: number[] }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    applyAwarenessUpdate(awareness, new Uint8Array(payload.update), 'remote-awareness');
  };

  const handleCollabLanguage = (payload: {
    sessionId: string;
    language: CodeLanguage;
    updatedBy: string;
  }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    const nextLang: CodeLanguage = payload.language === 'python' ? 'python' : 'javascript';
    currentLanguage = nextLang;
    callbacks?.onLanguageChange?.(nextLang);
  };

  const handleCollabPresence = (payload: {
    sessionId: string;
    participants: CollaboratorInfo[];
  }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    callbacks?.onParticipantsChange?.(payload.participants);
  };

  const handleCollabSaved = (payload: {
    sessionId: string;
    updatedAt: string;
    updatedBy: string;
  }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    callbacks?.onSaved?.(payload.updatedAt);
  };

  const handleCollabError = (payload: { sessionId: string; message: string }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    callbacks?.onError?.(payload.message);
  };

  ydoc.on('update', handleYDocUpdate);
  awareness.on('update', handleAwarenessUpdate);

  socket.on('connect', handleSocketConnect);
  socket.io.on('reconnect_attempt', handleReconnectAttempt);
  socket.on('disconnect', handleSocketDisconnect);
  socket.on('connect_error', handleSocketConnectError);
  socket.on('yjs:sync', handleYjsSync);
  socket.on('yjs:update', handleYjsUpdate);
  socket.on('yjs:awareness', handleYjsAwareness);
  socket.on('collab:language', handleCollabLanguage);
  socket.on('collab:presence', handleCollabPresence);
  socket.on('collab:saved', handleCollabSaved);
  socket.on('collab:error', handleCollabError);

  if (socket.connected) {
    joinRoom();
  }

  const handleBeforeUnload = () => {
    awareness.setLocalState(null);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', handleBeforeUnload);
  }

  return {
    ydoc,
    yText,
    awareness,
    setLanguage(language: CodeLanguage) {
      if (destroyed || !canEdit) return;
      const nextLang: CodeLanguage = language === 'python' ? 'python' : 'javascript';
      currentLanguage = nextLang;
      callbacks?.onLanguageChange?.(nextLang);
      if (socket.connected) {
        socket.emit('collab:language', { sessionId, language: nextLang });
      }
    },
    saveNow() {
      if (destroyed || !canEdit || !socket.connected) return;
      socket.emit('collab:save_now', { sessionId });
    },
    reconnect() {
      if (destroyed) return;
      setStatus('reconnecting');
      if (!socket.connected) {
        socket.connect();
      } else {
        joinRoom();
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;

      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', handleBeforeUnload);
      }

      awareness.setLocalState(null);
      if (socket.connected) {
        socket.emit('collab:leave', { sessionId });
      }

      ydoc.off('update', handleYDocUpdate);
      awareness.off('update', handleAwarenessUpdate);

      socket.off('connect', handleSocketConnect);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('disconnect', handleSocketDisconnect);
      socket.off('connect_error', handleSocketConnectError);
      socket.off('yjs:sync', handleYjsSync);
      socket.off('yjs:update', handleYjsUpdate);
      socket.off('yjs:awareness', handleYjsAwareness);
      socket.off('collab:language', handleCollabLanguage);
      socket.off('collab:presence', handleCollabPresence);
      socket.off('collab:saved', handleCollabSaved);
      socket.off('collab:error', handleCollabError);

      releaseSessionSocket(sessionId, socket);
      awareness.destroy();
      ydoc.destroy();
    },
  };
}
