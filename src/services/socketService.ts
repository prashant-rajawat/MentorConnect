import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '../../backend/src/realtime/socketContracts';
import { supabase } from '../lib/supabase';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface RealtimeRoomConfig {
  sessionId: string;
  userId: string;
  role: 'mentor' | 'student';
}

interface ManagedSocketEntry {
  socket: AppSocket;
  userId: string;
  latestToken: string;
  refCount: number;
}

const sessionSockets = new Map<string, ManagedSocketEntry>();
let userNotificationSocket: ManagedSocketEntry | null = null;

export function getCollaborationSocketUrl(): string {
  const configured = import.meta.env.VITE_SOCKET_URL?.trim() ?? '';
  if (configured.length > 0) {
    return configured;
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

function createAuthenticatedSocket(entry: ManagedSocketEntry): AppSocket {
  return io(getCollaborationSocketUrl(), {
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 15000,
    transports: ['websocket', 'polling'],
    auth: (cb) => {
      if (!supabase) {
        cb({ token: entry.latestToken });
        return;
      }
      supabase.auth
        .getSession()
        .then(({ data }) => {
          const fresh = data.session?.access_token?.trim();
          if (fresh) {
            entry.latestToken = fresh;
          }
          cb({ token: entry.latestToken });
        })
        .catch(() => {
          cb({ token: entry.latestToken });
        });
    },
  });
}

export function acquireSessionSocket(
  sessionId: string,
  userId: string,
  accessToken: string
): AppSocket {
  const existing = sessionSockets.get(sessionId);
  if (existing && existing.userId === userId) {
    existing.latestToken = accessToken;
    existing.refCount += 1;
    if (!existing.socket.connected) {
      existing.socket.connect();
    }
    return existing.socket;
  }

  if (existing && existing.userId !== userId) {
    existing.socket.removeAllListeners();
    existing.socket.disconnect();
    sessionSockets.delete(sessionId);
  }

  const entry: ManagedSocketEntry = {
    socket: null as unknown as AppSocket,
    userId,
    latestToken: accessToken,
    refCount: 1,
  };

  const socket = createAuthenticatedSocket(entry);
  entry.socket = socket;
  sessionSockets.set(sessionId, entry);
  return socket;
}

export function releaseSessionSocket(sessionId: string, socket: AppSocket): void {
  const entry = sessionSockets.get(sessionId);
  if (!entry || entry.socket !== socket) {
    return;
  }

  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    sessionSockets.delete(sessionId);
    socket.removeAllListeners();
    socket.disconnect();
  }
}

export function acquireUserNotificationSocket(userId: string, accessToken: string): AppSocket {
  if (userNotificationSocket && userNotificationSocket.userId === userId) {
    userNotificationSocket.latestToken = accessToken;
    userNotificationSocket.refCount += 1;
    if (!userNotificationSocket.socket.connected) {
      userNotificationSocket.socket.connect();
    }
    return userNotificationSocket.socket;
  }

  if (userNotificationSocket && userNotificationSocket.userId !== userId) {
    userNotificationSocket.socket.removeAllListeners();
    userNotificationSocket.socket.disconnect();
    userNotificationSocket = null;
  }

  const entry: ManagedSocketEntry = {
    socket: null as unknown as AppSocket,
    userId,
    latestToken: accessToken,
    refCount: 1,
  };
  entry.socket = createAuthenticatedSocket(entry);
  userNotificationSocket = entry;
  return entry.socket;
}

export function releaseUserNotificationSocket(socket: AppSocket): void {
  if (!userNotificationSocket || userNotificationSocket.socket !== socket) {
    return;
  }
  userNotificationSocket.refCount -= 1;
  if (userNotificationSocket.refCount <= 0) {
    userNotificationSocket = null;
    socket.removeAllListeners();
    socket.disconnect();
  }
}

export const socketService = {
  getServerUrl(): string {
    return getCollaborationSocketUrl();
  },

  getRoomIdentifier(sessionId: string): string {
    return `session:${sessionId}`;
  },
};
