import { Router } from 'express';
import { loadBackendEnv } from '../config/env';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const env = loadBackendEnv();
  res.json({
    service: 'mentorconnect-backend',
    status: 'ready',
    supabaseAuthConfigured: env.isSupabaseAuthConfigured,
    supabaseAdminConfigured: env.isSupabaseAdminConfigured,
    realtimeEnabled: true,
  });
});
