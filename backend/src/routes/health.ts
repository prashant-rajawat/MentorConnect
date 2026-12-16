import { Router } from 'express';
import { loadBackendEnv, loadWebRtcIceConfig } from '../config/env';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const env = loadBackendEnv();
  const rtcConfig = loadWebRtcIceConfig();

  res.json({
    service: 'mentorconnect-backend',
    status: 'ready',
    environment: env.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    supabaseAuthConfigured: env.isSupabaseAuthConfigured,
    supabaseAdminConfigured: env.isSupabaseAdminConfigured,
    realtimeEnabled: true,
    corsOriginsConfigured: env.allowedOrigins.length > 0,
    webrtcStunConfigured: rtcConfig.stunConfigured,
    webrtcTurnConfigured: rtcConfig.turnConfigured,
    codeExecutionConfigured: env.isCodeExecutionConfigured,
  });
});
