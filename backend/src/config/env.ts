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
  nodeEnv: string;
  isProduction: boolean;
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

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

function isSafeExecutionEndpoint(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata IP & link-local addresses to prevent SSRF via misconfiguration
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

  const nodeEnv = (process.env.NODE_ENV ?? 'development').trim() || 'development';
  const isProduction = nodeEnv === 'production';
  const parsedPort = Number(process.env.PORT ?? 3000);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;

  const rawClientOrigin = (process.env.CLIENT_ORIGIN ?? '').trim();
  const rawCorsAllowed = (process.env.CORS_ALLOWED_ORIGINS ?? '').trim();
  const appUrl = (process.env.APP_URL ?? '').trim();

  const configuredOrigins = [
    ...parseCommaList(rawClientOrigin),
    ...parseCommaList(rawCorsAllowed),
    ...(appUrl ? [appUrl] : []),
  ]
    .filter((entry) => entry !== '*')
    .map(normalizeOrigin)
    .filter(Boolean);

  if (!isProduction) {
    configuredOrigins.push('http://localhost:3000');
  }

  const allowedOrigins = Array.from(new Set(configuredOrigins));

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
    nodeEnv,
    isProduction,
    port,
    clientOrigin: rawClientOrigin || (isProduction ? '' : 'http://localhost:3000'),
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

export function isOriginAllowed(origin: string | undefined, env: BackendEnvConfig): boolean {
  if (!origin) return false;
  const normalized = normalizeOrigin(origin);

  if (env.allowedOrigins.includes(normalized)) {
    return true;
  }

  // Allow local development and hosted preview origins without opening production wildcards
  if (!env.isProduction) {
    if (env.clientOrigin === '*') {
      return true;
    }
    if (
      normalized.startsWith('http://localhost:') ||
      normalized.startsWith('https://localhost:') ||
      normalized.startsWith('http://127.0.0.1:')
    ) {
      return true;
    }
  }

  if (normalized.endsWith('.run.app') && normalized.startsWith('https://')) {
    return true;
  }

  return false;
}

export function logProductionConfigWarnings(env: BackendEnvConfig): void {
  if (!env.isProduction) return;

  if (!env.isSupabaseAuthConfigured) {
    console.warn(
      '[mentorconnect-backend] Warning: SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) are not configured.'
    );
  }
  if (env.clientOrigin === '*') {
    console.warn(
      '[mentorconnect-backend] Warning: Wildcard CLIENT_ORIGIN="*" is ignored in production. Set explicit HTTPS origins in CLIENT_ORIGIN or CORS_ALLOWED_ORIGINS.'
    );
  } else if (env.allowedOrigins.length === 0) {
    console.warn(
      '[mentorconnect-backend] Warning: No production CORS origins configured. Set CLIENT_ORIGIN or CORS_ALLOWED_ORIGINS to your deployed frontend URL.'
    );
  }
  const rtcConfig = loadWebRtcIceConfig();
  if (!rtcConfig.turnConfigured) {
    console.warn(
      '[mentorconnect-backend] Notice: WEBRTC_TURN_URLS / WEBRTC_TURN_USERNAME / WEBRTC_TURN_CREDENTIAL are not set. Direct P2P calls across strict NATs may require TURN.'
    );
  }
}
