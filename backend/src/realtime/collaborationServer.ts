import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import * as Y from 'yjs';
import type { CodeLanguage, Database } from '../../../src/types/database';
import { loadBackendEnv } from '../config/env';
import {
  createUserScopedSupabaseClient,
  dispatchNotification,
  registerRealtimeEmitters,
  UUID_PATTERN,
} from '../lib/supabaseHelpers';
import type {
  CallPeerInfo,
  ChatMessagePayload,
  ClientToServerEvents,
  CollaboratorInfo,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from './socketContracts';

const PERSIST_DEBOUNCE_MS = 1500;
const MAX_CHAT_MESSAGE_LENGTH = 2000;

const DEFAULT_STARTER_CODE: Record<CodeLanguage, string> = {
  javascript: `// Shared JavaScript workspace\nfunction greet(name) {\n  return \`Hello, \${name}\`;\n}\n`,
  python: `# Shared Python workspace\ndef greet(name: str) -> str:\n    return f"Hello, {name}"\n`,
};

interface RoomState {
  sessionId: string;
  roomEpoch: string;
  ydoc: Y.Doc;
  yText: Y.Text;
  yMeta: Y.Map<string>;
  language: CodeLanguage;
  lastPersistedCode: string;
  lastPersistedLanguage: CodeLanguage;
  lastSavedAt: string | null;
  lastUpdatedBy: string | null;
  persistTimer: NodeJS.Timeout | null;
  persisting: boolean;
  participants: Map<string, CollaboratorInfo & { socketId: string; accessToken: string }>;
}

function isSessionEditable(status: string, scheduledEnd: string): boolean {
  const normalized = status.toLowerCase();
  if (normalized === 'cancelled' || normalized === 'completed') {
    return false;
  }
  if (normalized === 'in_progress') {
    return true;
  }
  const endMs = new Date(scheduledEnd).getTime();
  if (!Number.isNaN(endMs) && endMs < Date.now()) {
    return false;
  }
  return true;
}

function isSessionCallEligible(status: string, scheduledEnd: string): boolean {
  return isSessionEditable(status, scheduledEnd);
}

interface CallRoomEntry extends CallPeerInfo {
  socketId: string;
}

function toPublicPeerInfo(entry: CallRoomEntry): CallPeerInfo {
  return {
    userId: entry.userId,
    displayName: entry.displayName,
    role: entry.role,
    audioEnabled: entry.audioEnabled,
    videoEnabled: entry.videoEnabled,
    screenSharing: entry.screenSharing,
  };
}

export function attachCollaborationServer(httpServer: HttpServer) {
  const env = loadBackendEnv();
  const allowedOrigins = new Set(env.allowedOrigins);

  const io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || env.clientOrigin === '*' || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        if (
          origin.startsWith('http://localhost:') ||
          origin.startsWith('https://localhost:') ||
          origin.endsWith('.run.app')
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by Socket.IO CORS policy'));
      },
      credentials: true,
    },
    pingInterval: 20000,
    pingTimeout: 20000,
  });

  registerRealtimeEmitters({
    emitToUser(userId, event, payload) {
      if (event === 'notification:new') {
        io.to(`user:${userId}`).emit(
          'notification:new',
          payload as Parameters<ServerToClientEvents['notification:new']>[0]
        );
      }
    },
    emitToSession(sessionId, event, payload) {
      if (event === 'session:ended') {
        const typedPayload = payload as Parameters<ServerToClientEvents['session:ended']>[0];
        io.to(`session:${sessionId}`).emit('session:ended', typedPayload);
        io.to(`call:${sessionId}`).emit('session:ended', typedPayload);
        io.to(`chat:${sessionId}`).emit('session:ended', typedPayload);

        // Enforce immediate call room teardown when a session ends
        const activeCall = callRooms.get(sessionId);
        if (activeCall) {
          for (const entry of activeCall.values()) {
            const peerSocket = io.sockets.sockets.get(entry.socketId);
            if (peerSocket) {
              peerSocket.data.inCallSessionId = undefined;
              void peerSocket.leave(`call:${sessionId}`);
            }
          }
          callRooms.delete(sessionId);
        }

        const activeCollab = rooms.get(sessionId);
        if (activeCollab) {
          for (const participant of activeCollab.participants.values()) {
            const pSocket = io.sockets.sockets.get(participant.socketId);
            if (pSocket) {
              pSocket.data.canEdit = false;
            }
          }
        }
      }
    },
  });

  const rooms = new Map<string, RoomState>();
  const pendingRoomHydrations = new Map<string, Promise<RoomState>>();
  const callRooms = new Map<string, Map<string, CallRoomEntry>>();

  async function persistRoomToSupabase(
    room: RoomState,
    userId: string,
    accessToken: string
  ): Promise<void> {
    const currentCode = room.yText.toString();
    const currentLanguage = room.language;

    if (
      currentCode === room.lastPersistedCode &&
      currentLanguage === room.lastPersistedLanguage
    ) {
      return;
    }

    const client = createUserScopedSupabaseClient(accessToken);
    if (!client) return;

    room.persisting = true;
    try {
      const now = new Date().toISOString();
      const { data, error } = await client
        .from('session_code')
        .upsert(
          {
            session_id: room.sessionId,
            language: currentLanguage,
            code: currentCode,
            updated_by: userId,
            updated_at: now,
          },
          { onConflict: 'session_id' }
        )
        .select('updated_at, updated_by')
        .single();

      if (error) {
        io.to(`session:${room.sessionId}`).emit('collab:error', {
          sessionId: room.sessionId,
          message: `Code persistence rejected: ${error.message}`,
        });
        return;
      }

      room.lastPersistedCode = currentCode;
      room.lastPersistedLanguage = currentLanguage;
      room.lastSavedAt = data?.updated_at ?? now;
      room.lastUpdatedBy = data?.updated_by ?? userId;

      io.to(`session:${room.sessionId}`).emit('collab:saved', {
        sessionId: room.sessionId,
        updatedAt: room.lastSavedAt,
        updatedBy: userId,
      });
    } finally {
      room.persisting = false;
    }
  }

  function scheduleDebouncedPersist(room: RoomState, userId: string, accessToken: string) {
    if (room.persistTimer) {
      clearTimeout(room.persistTimer);
    }
    room.lastUpdatedBy = userId;
    room.persistTimer = setTimeout(() => {
      room.persistTimer = null;
      void persistRoomToSupabase(room, userId, accessToken);
    }, PERSIST_DEBOUNCE_MS);
  }

  async function getOrHydrateRoom(
    sessionId: string,
    client: SupabaseClient<Database>
  ): Promise<RoomState> {
    const existing = rooms.get(sessionId);
    if (existing) {
      return existing;
    }

    const pending = pendingRoomHydrations.get(sessionId);
    if (pending) {
      return pending;
    }

    const hydrationPromise = (async () => {
      const ydoc = new Y.Doc();
      const yText = ydoc.getText('code');
      const yMeta = ydoc.getMap<string>('meta');

      let initialLanguage: CodeLanguage = 'javascript';
      let initialCode = DEFAULT_STARTER_CODE.javascript;
      let lastSavedAt: string | null = null;
      let lastUpdatedBy: string | null = null;

      const { data, error } = await client
        .from('session_code')
        .select('session_id, language, code, updated_by, updated_at')
        .eq('session_id', sessionId)
        .maybeSingle();

      if (!error && data) {
        initialLanguage = data.language === 'python' ? 'python' : 'javascript';
        initialCode = data.code;
        lastSavedAt = data.updated_at;
        lastUpdatedBy = data.updated_by;
      }

      // Hydrate Yjs document with explicit 'supabase-hydrate' origin to avoid feedback loops
      ydoc.transact(() => {
        yText.insert(0, initialCode);
        yMeta.set('language', initialLanguage);
      }, 'supabase-hydrate');

      const room: RoomState = {
        sessionId,
        roomEpoch: crypto.randomUUID(),
        ydoc,
        yText,
        yMeta,
        language: initialLanguage,
        lastPersistedCode: data ? initialCode : '',
        lastPersistedLanguage: initialLanguage,
        lastSavedAt,
        lastUpdatedBy,
        persistTimer: null,
        persisting: false,
        participants: new Map(),
      };

      rooms.set(sessionId, room);
      return room;
    })();

    pendingRoomHydrations.set(sessionId, hydrationPromise);
    try {
      return await hydrationPromise;
    } finally {
      pendingRoomHydrations.delete(sessionId);
    }
  }

  function broadcastPresence(room: RoomState) {
    const list: CollaboratorInfo[] = Array.from(room.participants.values()).map((entry) => ({
      userId: entry.userId,
      displayName: entry.displayName,
      role: entry.role,
      color: entry.color,
    }));

    io.to(`session:${room.sessionId}`).emit('collab:presence', {
      sessionId: room.sessionId,
      participants: list,
    });
  }

  type CollaborationSocket = Socket<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >;

  async function leaveCurrentRoom(socket: CollaborationSocket) {
    const sessionId = socket.data.joinedSessionId;
    if (!sessionId) return;

    const room = rooms.get(sessionId);
    await socket.leave(`session:${sessionId}`);
    socket.data.joinedSessionId = undefined;
    socket.data.canEdit = false;

    if (!room) return;
    room.participants.delete(socket.id);
    broadcastPresence(room);

    if (room.participants.size === 0) {
      if (room.persistTimer) {
        clearTimeout(room.persistTimer);
        room.persistTimer = null;
        await persistRoomToSupabase(
          room,
          socket.data.user.id,
          socket.data.user.accessToken
        );
      }
      if (room.participants.size === 0 && rooms.get(sessionId) === room) {
        room.ydoc.destroy();
        rooms.delete(sessionId);
      }
    }
  }

  async function leaveCallRoom(socket: CollaborationSocket) {
    const sessionId = socket.data.inCallSessionId;
    if (!sessionId) return;

    socket.data.inCallSessionId = undefined;
    await socket.leave(`call:${sessionId}`);

    const callRoom = callRooms.get(sessionId);
    if (!callRoom) return;

    const existing = callRoom.get(socket.data.user.id);
    if (existing && existing.socketId === socket.id) {
      callRoom.delete(socket.data.user.id);
      io.to(`call:${sessionId}`).emit('call:peer-left', {
        sessionId,
        userId: socket.data.user.id,
      });
    }

    if (callRoom.size === 0) {
      callRooms.delete(sessionId);
    }
  }

  async function leaveChatRoom(socket: CollaborationSocket) {
    const sessionId = socket.data.chatSessionId;
    if (!sessionId) return;
    socket.data.chatSessionId = undefined;
    socket.data.chatReadOnly = false;
    socket.data.chatCounterpartId = undefined;
    socket.data.chatSessionTitle = undefined;
    await socket.leave(`chat:${sessionId}`);
  }

  // Authenticate every Socket.IO handshake via Supabase JWT (never trust client userId)
  io.use(async (socket, next) => {
    try {
      const token =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token.trim()
          : '';

      if (!token) {
        next(new Error('Authentication token is required for collaboration.'));
        return;
      }

      const client = createUserScopedSupabaseClient(token);
      if (!client) {
        next(new Error('Server Supabase configuration is missing.'));
        return;
      }

      const { data: userData, error: userError } = await client.auth.getUser(token);
      if (userError || !userData.user) {
        next(new Error('Invalid or expired authentication session.'));
        return;
      }

      const { data: profile, error: profileError } = await client
        .from('profiles')
        .select('id, role, display_name, avatar_url')
        .eq('id', userData.user.id)
        .maybeSingle();

      if (profileError || !profile) {
        next(new Error('Authenticated profile record not found.'));
        return;
      }

      socket.data.user = {
        id: profile.id,
        role: profile.role,
        displayName: profile.display_name || userData.user.email || 'Participant',
        avatarUrl: profile.avatar_url ?? null,
        color: profile.role === 'mentor' ? '#1D4ED8' : '#0D9488',
        accessToken: token,
      };

      next();
    } catch (err) {
      next(err instanceof Error ? err : new Error('Collaboration authentication failed.'));
    }
  });

  io.on('connection', (socket) => {
    // Subscribe authenticated socket to its own private notification channel
    void socket.join(`user:${socket.data.user.id}`);

    socket.on('collab:join', async ({ sessionId }, callback) => {
      try {
        if (!sessionId || !UUID_PATTERN.test(sessionId)) {
          callback?.({ ok: false, error: 'Invalid mentorship session ID.' });
          return;
        }

        const client = createUserScopedSupabaseClient(socket.data.user.accessToken);
        if (!client) {
          callback?.({ ok: false, error: 'Server Supabase configuration is missing.' });
          return;
        }

        // Verify session membership under RLS & explicit mentor/student match
        const { data: sessionRow, error: sessionError } = await client
          .from('mentorship_sessions')
          .select('id, mentor_id, student_id, status, scheduled_start, scheduled_end')
          .eq('id', sessionId)
          .maybeSingle();

        if (sessionError || !sessionRow) {
          callback?.({
            ok: false,
            error: 'Session not found or you are not an authorized participant.',
          });
          return;
        }

        const userId = socket.data.user.id;
        if (sessionRow.mentor_id !== userId && sessionRow.student_id !== userId) {
          callback?.({
            ok: false,
            error: 'Only the assigned mentor and student can collaborate in this session.',
          });
          return;
        }

        if (sessionRow.status.toLowerCase() === 'cancelled') {
          callback?.({
            ok: false,
            error: 'This mentorship session has been cancelled and cannot be joined.',
          });
          return;
        }

        if (socket.data.joinedSessionId && socket.data.joinedSessionId !== sessionId) {
          await leaveCurrentRoom(socket);
        }

        const canEdit = isSessionEditable(sessionRow.status, sessionRow.scheduled_end);
        const room = await getOrHydrateRoom(sessionId, client);

        await socket.join(`session:${sessionId}`);
        socket.data.joinedSessionId = sessionId;
        socket.data.canEdit = canEdit;

        room.participants.set(socket.id, {
          socketId: socket.id,
          userId: socket.data.user.id,
          displayName: socket.data.user.displayName,
          role: socket.data.user.role,
          color: socket.data.user.color,
          accessToken: socket.data.user.accessToken,
        });

        const initialSync = Array.from(Y.encodeStateAsUpdate(room.ydoc));
        const participantsList: CollaboratorInfo[] = Array.from(room.participants.values()).map(
          (entry) => ({
            userId: entry.userId,
            displayName: entry.displayName,
            role: entry.role,
            color: entry.color,
          })
        );

        broadcastPresence(room);

        callback?.({
          ok: true,
          canEdit,
          language: room.language,
          initialSync,
          roomEpoch: room.roomEpoch,
          updatedAt: room.lastSavedAt,
          participants: participantsList,
        });
      } catch (err) {
        callback?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to join collaboration room.',
        });
      }
    });

    socket.on('yjs:update', ({ sessionId, update }) => {
      if (socket.data.joinedSessionId !== sessionId || !socket.data.canEdit) {
        return;
      }

      const room = rooms.get(sessionId);
      if (!room || !Array.isArray(update) || update.length === 0) return;

      const bytes = new Uint8Array(update);
      Y.applyUpdate(room.ydoc, bytes, 'client-socket');

      socket.to(`session:${sessionId}`).emit('yjs:update', {
        sessionId,
        update,
      });

      scheduleDebouncedPersist(room, socket.data.user.id, socket.data.user.accessToken);
    });

    socket.on('yjs:awareness', ({ sessionId, update }) => {
      if (socket.data.joinedSessionId !== sessionId) {
        return;
      }
      if (!Array.isArray(update) || update.length === 0) return;

      socket.to(`session:${sessionId}`).emit('yjs:awareness', {
        sessionId,
        update,
      });
    });

    socket.on('collab:language', ({ sessionId, language }) => {
      if (socket.data.joinedSessionId !== sessionId || !socket.data.canEdit) {
        return;
      }

      const room = rooms.get(sessionId);
      if (!room) return;

      const nextLanguage: CodeLanguage = language === 'python' ? 'python' : 'javascript';
      if (room.language === nextLanguage) return;

      room.language = nextLanguage;
      room.ydoc.transact(() => {
        room.yMeta.set('language', nextLanguage);
      }, 'client-socket');

      io.to(`session:${sessionId}`).emit('collab:language', {
        sessionId,
        language: nextLanguage,
        updatedBy: socket.data.user.id,
      });

      scheduleDebouncedPersist(room, socket.data.user.id, socket.data.user.accessToken);
    });

    socket.on('collab:save_now', async ({ sessionId }) => {
      if (socket.data.joinedSessionId !== sessionId || !socket.data.canEdit) {
        return;
      }

      const room = rooms.get(sessionId);
      if (!room) return;

      if (room.persistTimer) {
        clearTimeout(room.persistTimer);
        room.persistTimer = null;
      }

      await persistRoomToSupabase(room, socket.data.user.id, socket.data.user.accessToken);
    });

    socket.on('collab:leave', async () => {
      await leaveCurrentRoom(socket);
    });

    // Phase 6: Real-time authenticated session chat
    socket.on('chat:join', async (payload, callback) => {
      try {
        const sessionId = payload?.sessionId;
        if (!sessionId || !UUID_PATTERN.test(sessionId)) {
          callback?.({ ok: false, error: 'Invalid mentorship session ID.' });
          return;
        }

        const client = createUserScopedSupabaseClient(socket.data.user.accessToken);
        if (!client) {
          callback?.({ ok: false, error: 'Server Supabase configuration is missing.' });
          return;
        }

        const { data: sessionRow, error: sessionError } = await client
          .from('mentorship_sessions')
          .select('id, mentor_id, student_id, title, status, scheduled_end')
          .eq('id', sessionId)
          .maybeSingle();

        if (sessionError || !sessionRow) {
          callback?.({
            ok: false,
            error: 'Session not found or you are not an authorized participant.',
          });
          return;
        }

        const userId = socket.data.user.id;
        if (sessionRow.mentor_id !== userId && sessionRow.student_id !== userId) {
          callback?.({
            ok: false,
            error: 'Only the assigned mentor and student can access this session chat.',
          });
          return;
        }

        if (sessionRow.status.toLowerCase() === 'cancelled') {
          callback?.({
            ok: false,
            error: 'Chat is unavailable because this session has been cancelled.',
          });
          return;
        }

        if (socket.data.chatSessionId && socket.data.chatSessionId !== sessionId) {
          await leaveChatRoom(socket);
        }

        const readOnly = !isSessionEditable(sessionRow.status, sessionRow.scheduled_end);
        await socket.join(`chat:${sessionId}`);
        socket.data.chatSessionId = sessionId;
        socket.data.chatReadOnly = readOnly;
        socket.data.chatCounterpartId =
          sessionRow.mentor_id === userId ? sessionRow.student_id : sessionRow.mentor_id;
        socket.data.chatSessionTitle = sessionRow.title;

        const { data: msgRows, error: msgError } = await client
          .from('session_messages')
          .select('id, session_id, sender_id, message_type, content, metadata, created_at')
          .eq('session_id', sessionId)
          .order('created_at', { ascending: true });

        if (msgError) {
          callback?.({ ok: false, error: msgError.message });
          return;
        }

        const rows = msgRows ?? [];
        const senderIds = Array.from(new Set(rows.map((r) => r.sender_id)));
        const profileMap = new Map<
          string,
          { displayName: string; role: 'mentor' | 'student'; avatarUrl: string | null }
        >();

        if (senderIds.length > 0) {
          const { data: profileRows } = await client
            .from('profiles')
            .select('id, role, display_name, avatar_url')
            .in('id', senderIds);

          for (const p of profileRows ?? []) {
            profileMap.set(p.id, {
              displayName: p.display_name || 'Participant',
              role: p.role,
              avatarUrl: p.avatar_url ?? null,
            });
          }
        }

        const messages: ChatMessagePayload[] = rows.map((row) => {
          const sender = profileMap.get(row.sender_id);
          const meta =
            row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
              ? (row.metadata as Record<string, unknown>)
              : null;
          return {
            id: row.id,
            sessionId: row.session_id,
            senderId: row.sender_id,
            senderName: sender?.displayName ?? 'Participant',
            senderRole: sender?.role ?? (row.sender_id === sessionRow.mentor_id ? 'mentor' : 'student'),
            senderAvatarUrl: sender?.avatarUrl ?? null,
            messageType: row.message_type,
            content: row.content,
            metadata: row.metadata,
            createdAt: row.created_at,
            clientMessageId:
              typeof meta?.clientMessageId === 'string' ? meta.clientMessageId : undefined,
          };
        });

        callback?.({ ok: true, readOnly, messages });
      } catch (err) {
        callback?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to join session chat.',
        });
      }
    });

    socket.on('chat:send', async (payload, callback) => {
      try {
        const sessionId = payload?.sessionId;
        if (!sessionId || socket.data.chatSessionId !== sessionId) {
          callback?.({
            ok: false,
            error: 'Join the session chat room before sending messages.',
          });
          return;
        }

        const trimmed = typeof payload.content === 'string' ? payload.content.trim() : '';
        if (!trimmed) {
          callback?.({ ok: false, error: 'Message cannot be empty.' });
          return;
        }

        if (trimmed.length > MAX_CHAT_MESSAGE_LENGTH) {
          callback?.({
            ok: false,
            error: `Message must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer.`,
          });
          return;
        }

        const client = createUserScopedSupabaseClient(socket.data.user.accessToken);
        if (!client) {
          callback?.({ ok: false, error: 'Server Supabase configuration is missing.' });
          return;
        }

        // Re-check session status server-side before accepting write
        const { data: sessionRow, error: sessionError } = await client
          .from('mentorship_sessions')
          .select('id, mentor_id, student_id, title, status, scheduled_end')
          .eq('id', sessionId)
          .maybeSingle();

        if (
          sessionError ||
          !sessionRow ||
          (sessionRow.mentor_id !== socket.data.user.id &&
            sessionRow.student_id !== socket.data.user.id)
        ) {
          callback?.({ ok: false, error: 'Unauthorized session chat write.' });
          return;
        }

        if (!isSessionEditable(sessionRow.status, sessionRow.scheduled_end)) {
          socket.data.chatReadOnly = true;
          callback?.({
            ok: false,
            error: 'This session is closed. Messaging is read-only.',
          });
          return;
        }

        const clientMessageId =
          typeof payload.clientMessageId === 'string' && payload.clientMessageId.trim()
            ? payload.clientMessageId.trim().slice(0, 64)
            : undefined;

        const { data: inserted, error: insertError } = await client
          .from('session_messages')
          .insert({
            session_id: sessionId,
            // Strictly derived from verified JWT identity, never from client input
            sender_id: socket.data.user.id,
            message_type: 'text',
            content: trimmed,
            metadata: clientMessageId ? { clientMessageId } : {},
          })
          .select('id, session_id, sender_id, message_type, content, metadata, created_at')
          .single();

        if (insertError || !inserted) {
          callback?.({
            ok: false,
            error: insertError?.message ?? 'Unable to persist chat message.',
          });
          return;
        }

        const chatMessage: ChatMessagePayload = {
          id: inserted.id,
          sessionId: inserted.session_id,
          senderId: inserted.sender_id,
          senderName: socket.data.user.displayName,
          senderRole: socket.data.user.role,
          senderAvatarUrl: socket.data.user.avatarUrl,
          messageType: inserted.message_type,
          content: inserted.content,
          metadata: inserted.metadata,
          createdAt: inserted.created_at,
          clientMessageId,
        };

        io.to(`chat:${sessionId}`).emit('chat:message', {
          sessionId,
          message: chatMessage,
        });

        const counterpartId =
          sessionRow.mentor_id === socket.data.user.id
            ? sessionRow.student_id
            : sessionRow.mentor_id;

        void dispatchNotification({
          client,
          recipientId: counterpartId,
          type: 'chat_message',
          title: `New message from ${socket.data.user.displayName}`,
          body: trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed,
          link: `/workspace/${sessionId}`,
          metadata: { sessionId, messageId: inserted.id },
        });

        callback?.({ ok: true, message: chatMessage });
      } catch (err) {
        callback?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to send chat message.',
        });
      }
    });

    socket.on('chat:leave', async () => {
      await leaveChatRoom(socket);
    });

    socket.on('call:join', async (payload, callback) => {
      try {
        const sessionId = payload?.sessionId;
        if (!sessionId || !UUID_PATTERN.test(sessionId)) {
          callback?.({ ok: false, error: 'Invalid mentorship session ID.' });
          return;
        }

        const client = createUserScopedSupabaseClient(socket.data.user.accessToken);
        if (!client) {
          callback?.({ ok: false, error: 'Server Supabase configuration is missing.' });
          return;
        }

        const { data: sessionRow, error: sessionError } = await client
          .from('mentorship_sessions')
          .select('id, mentor_id, student_id, status, scheduled_end')
          .eq('id', sessionId)
          .maybeSingle();

        if (sessionError || !sessionRow) {
          callback?.({
            ok: false,
            error: 'Session not found or you are not an authorized participant.',
          });
          return;
        }

        const userId = socket.data.user.id;
        if (sessionRow.mentor_id !== userId && sessionRow.student_id !== userId) {
          callback?.({
            ok: false,
            error: 'Only the assigned mentor and student can join this video call.',
          });
          return;
        }

        if (!isSessionCallEligible(sessionRow.status, sessionRow.scheduled_end)) {
          const normalized = sessionRow.status.toLowerCase();
          callback?.({
            ok: false,
            error:
              normalized === 'cancelled' || normalized === 'completed'
                ? `Video calls are unavailable because this session is ${normalized}.`
                : 'Video calls are unavailable because the scheduled session window has ended.',
          });
          return;
        }

        if (socket.data.inCallSessionId && socket.data.inCallSessionId !== sessionId) {
          await leaveCallRoom(socket);
        }

        let callRoom = callRooms.get(sessionId);
        if (!callRoom) {
          callRoom = new Map();
          callRooms.set(sessionId, callRoom);
        }

        // Evict stale call socket if same user refreshed/reconnected before old socket dropped
        const staleEntry = callRoom.get(userId);
        if (staleEntry && staleEntry.socketId !== socket.id) {
          const staleSocket = io.sockets.sockets.get(staleEntry.socketId);
          if (staleSocket) {
            staleSocket.data.inCallSessionId = undefined;
            await staleSocket.leave(`call:${sessionId}`);
          }
          callRoom.delete(userId);
          io.to(`call:${sessionId}`).emit('call:peer-left', { sessionId, userId });
        }

        await socket.join(`call:${sessionId}`);
        socket.data.inCallSessionId = sessionId;

        const entry: CallRoomEntry = {
          socketId: socket.id,
          userId,
          displayName: socket.data.user.displayName,
          role: socket.data.user.role,
          audioEnabled: payload.audioEnabled !== false,
          videoEnabled: payload.videoEnabled !== false,
          screenSharing: Boolean(payload.screenSharing),
        };

        let remoteEntry: CallRoomEntry | undefined;
        for (const [otherUserId, otherEntry] of callRoom.entries()) {
          if (otherUserId !== userId) {
            remoteEntry = otherEntry;
            break;
          }
        }

        callRoom.set(userId, entry);

        const publicPeer = toPublicPeerInfo(entry);
        socket.to(`call:${sessionId}`).emit('call:peer-joined', {
          sessionId,
          peer: publicPeer,
        });

        const remoteOnline = Boolean(remoteEntry);
        callback?.({
          ok: true,
          remoteOnline,
          shouldInitiate: socket.data.user.role === 'mentor' && remoteOnline,
          remotePeer: remoteEntry ? toPublicPeerInfo(remoteEntry) : undefined,
        });
      } catch (err) {
        callback?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to join video call room.',
        });
      }
    });

    socket.on('call:offer', (payload) => {
      if (!payload || socket.data.inCallSessionId !== payload.sessionId) {
        if (payload?.sessionId) {
          socket.emit('call:error', {
            sessionId: payload.sessionId,
            message: 'You are not authorized to send call offers for this session.',
          });
        }
        return;
      }

      if (payload.type !== 'offer' || typeof payload.sdp !== 'string' || !payload.sdp) {
        return;
      }

      socket.to(`call:${payload.sessionId}`).emit('call:offer', {
        sessionId: payload.sessionId,
        type: 'offer',
        sdp: payload.sdp,
        fromUserId: socket.data.user.id,
      });
    });

    socket.on('call:answer', (payload) => {
      if (!payload || socket.data.inCallSessionId !== payload.sessionId) {
        if (payload?.sessionId) {
          socket.emit('call:error', {
            sessionId: payload.sessionId,
            message: 'You are not authorized to send call answers for this session.',
          });
        }
        return;
      }

      if (payload.type !== 'answer' || typeof payload.sdp !== 'string' || !payload.sdp) {
        return;
      }

      socket.to(`call:${payload.sessionId}`).emit('call:answer', {
        sessionId: payload.sessionId,
        type: 'answer',
        sdp: payload.sdp,
        fromUserId: socket.data.user.id,
      });
    });

    socket.on('call:ice-candidate', (payload) => {
      if (!payload || socket.data.inCallSessionId !== payload.sessionId) {
        return;
      }

      if (typeof payload.candidate !== 'string') {
        return;
      }

      socket.to(`call:${payload.sessionId}`).emit('call:ice-candidate', {
        sessionId: payload.sessionId,
        candidate: payload.candidate,
        sdpMid: payload.sdpMid ?? null,
        sdpMLineIndex: payload.sdpMLineIndex ?? null,
        usernameFragment: payload.usernameFragment ?? null,
        fromUserId: socket.data.user.id,
      });
    });

    socket.on('call:media-state', (payload) => {
      if (!payload || socket.data.inCallSessionId !== payload.sessionId) {
        return;
      }

      const callRoom = callRooms.get(payload.sessionId);
      const existing = callRoom?.get(socket.data.user.id);
      if (existing) {
        existing.audioEnabled = Boolean(payload.audioEnabled);
        existing.videoEnabled = Boolean(payload.videoEnabled);
        existing.screenSharing = Boolean(payload.screenSharing);
      }

      socket.to(`call:${payload.sessionId}`).emit('call:media-state', {
        sessionId: payload.sessionId,
        audioEnabled: Boolean(payload.audioEnabled),
        videoEnabled: Boolean(payload.videoEnabled),
        screenSharing: Boolean(payload.screenSharing),
        fromUserId: socket.data.user.id,
      });
    });

    socket.on('call:leave', async () => {
      await leaveCallRoom(socket);
    });

    socket.on('disconnect', async () => {
      await Promise.all([
        leaveCurrentRoom(socket),
        leaveCallRoom(socket),
        leaveChatRoom(socket),
      ]);
    });
  });

  return io;
}
