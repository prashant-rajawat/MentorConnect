import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { ensureBackendEnvLoaded } from './backend/src/config/env';
import {
  attachBackendErrorHandler,
  createBackendServer,
  registerGracefulShutdown,
} from './backend/src/server';

ensureBackendEnvLoaded();

async function startServer() {
  const { app, httpServer, io } = createBackendServer();
  const port = Number(process.env.PORT ?? 3000);

  // Return structured JSON 404 for unknown /api/* routes instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  attachBackendErrorHandler(app);
  registerGracefulShutdown(httpServer, io);

  httpServer.listen(Number.isFinite(port) ? port : 3000, '0.0.0.0', () => {
    console.log(
      `MentorConnect server listening on http://0.0.0.0:${Number.isFinite(port) ? port : 3000}`
    );
  });
}

void startServer();
