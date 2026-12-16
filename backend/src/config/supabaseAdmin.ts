import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../../src/types/database';
import { loadBackendEnv } from './env';

export function createSupabaseAdminClient(): SupabaseClient<Database> | null {
  const env = loadBackendEnv();
  if (!env.isSupabaseAdminConfigured) {
    return null;
  }

  return createClient<Database>(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
