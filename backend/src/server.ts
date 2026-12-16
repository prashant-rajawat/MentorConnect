import http from 'node:http';
import express from 'express';
import { loadBackendEnv } from './config/env';
import { apiMutationRateLimiter, apiReadRateLimiter } from './middleware/rateLimit';
import { attachCollaborationServer } from './realtime/collaborationServer';
import { codeExecutionRouter } from './routes/codeExecution';
import { healthRouter } from './routes/health';
import { mentorshipRequestsRouter, mentorsRouter } from './routes/mentors';
import { notificationsRouter } from './routes/notifications';
import { sessionsRouter } from './routes/sessions';

export function createBackendServer() {
  const app = express();
  const env = loadBackendEnv();
  const allowedOriginSet = new Set(env.allowedOrigins);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const requestOrigin = req.headers.origin;
    if (requestOrigin) {
      const isAllowed =
        env.clientOrigin === '*' ||
        allowedOriginSet.has(requestOrigin) ||
        requestOrigin.startsWith('http://localhost:') ||
        requestOrigin.startsWith('https://localhost:') ||
        requestOrigin.endsWith('.run.app');

      if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Vary', 'Origin');
      }
    } else if (env.clientOrigin !== '*') {
      res.setHeader('Access-Control-Allow-Origin', env.clientOrigin);
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      apiReadRateLimiter(req, res, next);
      return;
    }
    apiMutationRateLimiter(req, res, next);
  });

  app.use('/api/health', healthRouter);
  app.use('/api/sessions', sessionsRouter);
  app.use('/api/mentors', mentorsRouter);
  app.use('/api/mentorship-requests', mentorshipRequestsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/code-execution', codeExecutionRouter);

  const httpServer = http.createServer(app);
  const io = attachCollaborationServer(httpServer);

  return { app, httpServer, io, env };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { httpServer, env } = createBackendServer();
  httpServer.listen(env.port, () => {
    console.log(`MentorConnect backend listening on port ${env.port}`);
  });
}
