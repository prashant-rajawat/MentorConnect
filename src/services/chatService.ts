import { acquireSessionSocket, releaseSessionSocket } from './socketService';
import type { ChatConnectionStatus, SessionMessage } from '../types/workspace';

export interface SessionChatCallbacks {
  onStatusChange: (status: ChatConnectionStatus) => void;
  onHistoryLoaded: (messages: SessionMessage[], readOnly: boolean) => void;
  onMessageReceived: (message: SessionMessage) => void;
  onSessionEnded: (payload: { sessionId: string; endedBy: string; completedAt: string }) => void;
  onError: (message: string | null) => void;
}

export interface SessionChatController {
  sendMessage: (content: string) => Promise<SessionMessage>;
  reconnect: () => void;
  destroy: () => void;
}

export function createSessionChatController(params: {
  sessionId: string;
  userId: string;
  accessToken: string;
  readOnly?: boolean;
  callbacks: SessionChatCallbacks;
}): SessionChatController {
  const { sessionId, userId, accessToken, callbacks } = params;
  const socket = acquireSessionSocket(sessionId, userId, accessToken);

  let destroyed = false;
  let roomReadOnly = Boolean(params.readOnly);

  const joinChatRoom = () => {
    if (destroyed || !socket.connected) return;
    callbacks.onStatusChange(roomReadOnly ? 'read_only' : 'connecting');

    socket.emit('chat:join', { sessionId }, (ack) => {
      if (destroyed) return;
      if (!ack?.ok) {
        callbacks.onStatusChange('error');
        callbacks.onError(ack?.error ?? 'Unable to connect to real-time session chat.');
        return;
      }

      roomReadOnly = Boolean(ack.readOnly || params.readOnly);
      callbacks.onError(null);
      callbacks.onHistoryLoaded(ack.messages ?? [], roomReadOnly);
      callbacks.onStatusChange(roomReadOnly ? 'read_only' : 'connected');
    });
  };

  const handleConnect = () => {
    joinChatRoom();
  };

  const handleDisconnect = (reason: string) => {
    if (destroyed) return;
    if (reason === 'io client disconnect') {
      callbacks.onStatusChange('disconnected');
      return;
    }
    callbacks.onStatusChange('reconnecting');
  };

  const handleReconnectAttempt = () => {
    if (destroyed) return;
    callbacks.onStatusChange('reconnecting');
  };

  const handleConnectError = (err: Error) => {
    if (destroyed) return;
    callbacks.onStatusChange('error');
    callbacks.onError(err.message || 'Unable to connect to chat server.');
  };

  const handleIncomingMessage = (payload: { sessionId: string; message: SessionMessage }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    callbacks.onMessageReceived(payload.message);
  };

  const handleChatError = (payload: { sessionId: string; message: string }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    callbacks.onError(payload.message);
  };

  const handleSessionEnded = (payload: {
    sessionId: string;
    endedBy: string;
    completedAt: string;
  }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    roomReadOnly = true;
    callbacks.onStatusChange('read_only');
    callbacks.onSessionEnded(payload);
  };

  socket.on('connect', handleConnect);
  socket.on('disconnect', handleDisconnect);
  socket.io.on('reconnect_attempt', handleReconnectAttempt);
  socket.on('connect_error', handleConnectError);
  socket.on('chat:message', handleIncomingMessage);
  socket.on('chat:error', handleChatError);
  socket.on('session:ended', handleSessionEnded);

  if (socket.connected) {
    joinChatRoom();
  } else {
    callbacks.onStatusChange('connecting');
    socket.connect();
  }

  return {
    sendMessage(content: string): Promise<SessionMessage> {
      const trimmed = content.trim();
      if (!trimmed) {
        return Promise.reject(new Error('Message cannot be empty.'));
      }
      if (roomReadOnly) {
        return Promise.reject(new Error('This session is closed. Chat is read-only.'));
      }
      if (!socket.connected) {
        return Promise.reject(new Error('Chat is offline. Waiting for connection to restore.'));
      }

      const clientMessageId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      return new Promise<SessionMessage>((resolve, reject) => {
        socket.emit(
          'chat:send',
          {
            sessionId,
            content: trimmed,
            clientMessageId,
          },
          (ack) => {
            if (!ack?.ok || !ack.message) {
              const errMsg = ack?.error ?? 'Unable to send chat message.';
              callbacks.onError(errMsg);
              reject(new Error(errMsg));
              return;
            }
            callbacks.onError(null);
            callbacks.onMessageReceived(ack.message);
            resolve(ack.message);
          }
        );
      });
    },

    reconnect() {
      if (destroyed) return;
      callbacks.onError(null);
      callbacks.onStatusChange('connecting');
      if (socket.connected) {
        joinChatRoom();
      } else {
        socket.connect();
      }
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      socket.emit('chat:leave', { sessionId });
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('connect_error', handleConnectError);
      socket.off('chat:message', handleIncomingMessage);
      socket.off('chat:error', handleChatError);
      socket.off('session:ended', handleSessionEnded);
      releaseSessionSocket(sessionId, socket);
    },
  };
}
