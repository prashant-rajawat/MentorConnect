import type { Request, Response } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '../../../src/types/database';
import type { UserRole } from '../../../src/types/user';
import { loadBackendEnv } from '../config/env';

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const CORE_PROFILE_SELECT =
  'id, role, display_name, bio, avatar_url, timezone, skills, created_at, updated_at';

export const EXTENDED_PROFILE_SELECT =
  'id, role, display_name, bio, avatar_url, timezone, skills, headline, expertise, years_experience, availability_notes, is_discoverable, created_at, updated_at';

export interface AuthenticatedRequestContext {
  client: SupabaseClient<Database>;
  userId: string;
  role: UserRole;
  displayName: string;
  accessToken: string;
}

export function createUserScopedSupabaseClient(
  accessToken: string
): SupabaseClient<Database> | null {
  const env = loadBackendEnv();
  const key = env.supabaseAnonKey || env.supabaseServiceRoleKey;
  if (!env.supabaseUrl || !key) {
    return null;
  }

  return createClient<Database>(env.supabaseUrl, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export async function authenticateUserClient(
  req: Request,
  res: Response
): Promise<AuthenticatedRequestContext | null> {
  const env = loadBackendEnv();
  const key = env.supabaseAnonKey || env.supabaseServiceRoleKey;
  if (!env.supabaseUrl || !key) {
    res.status(503).json({
      error: 'Supabase backend credentials are not configured.',
    });
    return null;
  }

  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication Bearer token is required.' });
    return null;
  }

  const userClient = createUserScopedSupabaseClient(token);
  if (!userClient) {
    res.status(503).json({ error: 'Supabase client could not be initialized.' });
    return null;
  }

  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return null;
  }

  const { data: profile } = await userClient
    .from('profiles')
    .select('id, role, display_name')
    .eq('id', userData.user.id)
    .maybeSingle();

  const metaRole = userData.user.user_metadata?.role === 'mentor' ? 'mentor' : 'student';

  return {
    client: userClient,
    userId: userData.user.id,
    role: profile?.role ?? metaRole,
    displayName: profile?.display_name || userData.user.email || 'Participant',
    accessToken: token,
  };
}

export function isMissingRelationOrColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const message = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    message.includes('does not exist') ||
    message.includes('could not find the table') ||
    message.includes('could not find the column')
  );
}

export type RealtimeEmitter = (userId: string, event: string, payload: unknown) => void;

let realtimeUserEmitter: RealtimeEmitter | null = null;
let realtimeSessionEmitter: ((sessionId: string, event: string, payload: unknown) => void) | null =
  null;

export function registerRealtimeEmitters(emitters: {
  emitToUser: RealtimeEmitter;
  emitToSession: (sessionId: string, event: string, payload: unknown) => void;
}) {
  realtimeUserEmitter = emitters.emitToUser;
  realtimeSessionEmitter = emitters.emitToSession;
}

export function emitRealtimeSessionEvent(sessionId: string, event: string, payload: unknown) {
  realtimeSessionEmitter?.(sessionId, event, payload);
}

export async function dispatchNotification(params: {
  client: SupabaseClient<Database>;
  recipientId: string;
  type: string;
  title: string;
  body: string;
  link?: string | null;
  metadata?: Json;
}): Promise<void> {
  const { client, recipientId, type, title, body, link = null, metadata = {} } = params;
  try {
    const { data, error } = await client.rpc('emit_mentorship_notification', {
      p_recipient_id: recipientId,
      p_type: type,
      p_title: title,
      p_body: body,
      p_link: link,
      p_metadata: metadata,
    });

    if (!error && data) {
      realtimeUserEmitter?.(recipientId, 'notification:new', {
        id: data.id,
        userId: data.user_id,
        type: data.type,
        title: data.title,
        body: data.body,
        link: data.link,
        metadata: data.metadata,
        isRead: data.is_read,
        createdAt: data.created_at,
      });
    }
  } catch {
    // Graceful no-op if notifications table/RPC migration has not been applied yet
  }
}
