import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  isOriginAllowed,
  loadBackendEnv,
  logProductionConfigWarnings,
} from './config/env';
import { apiMutationRateLimiter, apiReadRateLimiter } from './middleware/rateLimit';
import { attachCollaborationServer } from './realtime/collaborationServer';
import { codeExecutionRouter } from './routes/codeExecution';
import { healthRouter } from './routes/health';
import { mentorshipRequestsRouter, mentorsRouter } from './routes/mentors';
import { notificationsRouter } from './routes/notifications';
import { sessionsRouter } from './routes/sessions';

export function attachBackendErrorHandler(app: Express): void {
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;

    console.error(
      JSON.stringify({
        level: 'error',
        event: 'http_unhandled_error',
        method: req.method,
        path: req.path,
        status,
        message: err instanceof Error ? err.message : 'Unexpected server error',
        timestamp: new Date().toISOString(),
      })
    );

    if (res.headersSent) return;
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: status >= 500 ? 'Internal server error.' : 'Request could not be processed.',
    });
  });
}

export function registerGracefulShutdown(
  httpServer: http.Server,
  io: { close: (cb?: () => void) => void }
): void {
  let shuttingDown = false;

  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'server_shutdown_started',
        signal,
        timestamp: new Date().toISOString(),
      })
    );

    io.close(() => {
      httpServer.close(() => {
        process.exit(0);
      });
    });

    setTimeout(() => {
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export function createBackendServer() {
  const app = express();
  const env = loadBackendEnv();

  logProductionConfigWarnings(env);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const startMs = Date.now();
    res.on('finish', () => {
      const isHealthPath = req.path === '/api/health' || req.path === '/healthz';
      if (isHealthPath && res.statusCode < 400) {
        return;
      }
      if (!env.isProduction && !req.path.startsWith('/api')) {
        return;
      }
      console.log(
        JSON.stringify({
          level: res.statusCode >= 500 ? 'error' : 'info',
          event: 'http_request',
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs: Date.now() - startMs,
          timestamp: new Date().toISOString(),
        })
      );
    });
    next();
  });

  app.use((req, res, next) => {
    const requestOrigin = req.headers.origin;
    if (requestOrigin && isOriginAllowed(requestOrigin, env)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    if (req.method === 'OPTIONS') {
      if (requestOrigin && !isOriginAllowed(requestOrigin, env)) {
        res.status(403).end();
        return;
      }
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

  app.use('/healthz', healthRouter);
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

const currentFile = fileURLToPath(import.meta.url);
const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : '';

if (entryFile && entryFile === currentFile) {
  const { app, httpServer, io, env } = createBackendServer();

  app.get('/', (_req, res) => {
    res.json({
      service: 'mentorconnect-backend',
      status: 'running',
      healthEndpoint: '/api/health',
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  attachBackendErrorHandler(app);
  registerGracefulShutdown(httpServer, io);

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'backend_listening',
        port: env.port,
        environment: env.nodeEnv,
        timestamp: new Date().toISOString(),
      })
    );
  });
}
