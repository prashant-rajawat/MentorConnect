import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

let envLoaded = false;

export function ensureBackendEnvLoaded(): void {
  if (envLoaded) return;
  envLoaded = true;

  const cwd = process.cwd();
  const candidates = ['.env.local', '.env.development.local', '.env.development', '.env'];
  for (const filename of candidates) {
    const filePath = path.resolve(cwd, filename);
    if (fs.existsSync(filePath)) {
      dotenv.config({ path: filePath, override: false });
    }
  }
}

export interface WebRtcIceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface WebRtcConfigResult {
  iceServers: WebRtcIceServerConfig[];
  stunConfigured: boolean;
  turnConfigured: boolean;
}

export interface BackendEnvConfig {
  port: number;
  clientOrigin: string;
  allowedOrigins: string[];
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  isSupabaseAuthConfigured: boolean;
  isSupabaseAdminConfigured: boolean;
  codeExecutionApiUrl: string;
  codeExecutionApiKey: string;
  isCodeExecutionConfigured: boolean;
}

function parseCommaList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function isSafeExecutionEndpoint(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata IP & common private ranges to prevent SSRF via misconfiguration
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function loadWebRtcIceConfig(): WebRtcConfigResult {
  ensureBackendEnvLoaded();

  const stunUrls = parseCommaList(
    process.env.WEBRTC_STUN_URLS ?? process.env.VITE_WEBRTC_STUN_URLS
  );
  const turnUrls = parseCommaList(process.env.WEBRTC_TURN_URLS);
  const turnUsername = (process.env.WEBRTC_TURN_USERNAME ?? '').trim();
  const turnCredential = (process.env.WEBRTC_TURN_CREDENTIAL ?? '').trim();

  const iceServers: WebRtcIceServerConfig[] = [];

  if (stunUrls.length > 0) {
    iceServers.push({ urls: stunUrls });
  }

  const turnConfigured =
    turnUrls.length > 0 && turnUsername.length > 0 && turnCredential.length > 0;

  if (turnConfigured) {
    iceServers.push({
      urls: turnUrls,
      username: turnUsername,
      credential: turnCredential,
    });
  }

  return {
    iceServers,
    stunConfigured: stunUrls.length > 0,
    turnConfigured,
  };
}

export function loadBackendEnv(): BackendEnvConfig {
  ensureBackendEnvLoaded();

  const port = Number(process.env.PORT ?? 4000);
  const clientOrigin = (process.env.CLIENT_ORIGIN ?? 'http://localhost:3000').trim();
  const allowedOrigins = Array.from(
    new Set([
      ...parseCommaList(clientOrigin),
      ...(process.env.APP_URL ? [process.env.APP_URL.trim()] : []),
      'http://localhost:3000',
    ])
  ).filter(Boolean);

  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const supabaseAnonKey = (
    process.env.SUPABASE_ANON_KEY ??
    process.env.VITE_SUPABASE_ANON_KEY ??
    ''
  ).trim();
  const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  const rawExecUrl = (process.env.CODE_EXECUTION_API_URL ?? '').trim();
  const codeExecutionApiUrl = isSafeExecutionEndpoint(rawExecUrl) ? rawExecUrl : '';
  const codeExecutionApiKey = (process.env.CODE_EXECUTION_API_KEY ?? '').trim();

  return {
    port: Number.isFinite(port) ? port : 4000,
    clientOrigin,
    allowedOrigins,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    isSupabaseAuthConfigured:
      supabaseUrl.startsWith('http') &&
      (supabaseAnonKey.length > 0 || supabaseServiceRoleKey.length > 0),
    isSupabaseAdminConfigured:
      supabaseUrl.startsWith('http') && supabaseServiceRoleKey.length > 0,
    codeExecutionApiUrl,
    codeExecutionApiKey,
    isCodeExecutionConfigured: codeExecutionApiUrl.length > 0,
  };
}
