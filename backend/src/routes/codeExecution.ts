import { Router } from 'express';
import { loadBackendEnv } from '../config/env';
import { authenticateUserClient, UUID_PATTERN } from '../lib/supabaseHelpers';
import { codeExecutionRateLimiter } from '../middleware/rateLimit';

export const codeExecutionRouter = Router();

const MAX_CODE_BYTES = 50_000;
const EXECUTION_TIMEOUT_MS = 5_000;

codeExecutionRouter.get('/status', (_req, res) => {
  const env = loadBackendEnv();
  res.json({
    configured: env.isCodeExecutionConfigured,
    supportedLanguages: ['javascript', 'python'],
    mode: env.isCodeExecutionConfigured ? 'external_sandbox' : 'disabled',
  });
});

codeExecutionRouter.post(
  '/sessions/:sessionId/execute',
  codeExecutionRateLimiter,
  async (req, res) => {
    const auth = await authenticateUserClient(req, res);
    if (!auth) return;

    const env = loadBackendEnv();
    if (!env.isCodeExecutionConfigured) {
      res.status(503).json({
        configured: false,
        error:
          'Isolated code execution sandbox is not configured on this server. Set CODE_EXECUTION_API_URL to enable sandboxed runs.',
      });
      return;
    }

    const { sessionId } = req.params;
    if (!sessionId || !UUID_PATTERN.test(sessionId)) {
      res.status(400).json({ error: 'Invalid mentorship session ID.' });
      return;
    }

    const language = req.body?.language;
    const code = req.body?.code;

    if (language !== 'javascript' && language !== 'python') {
      res.status(400).json({ error: 'Only javascript and python are supported.' });
      return;
    }

    if (typeof code !== 'string' || code.length === 0) {
      res.status(400).json({ error: 'Code content is required.' });
      return;
    }

    if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
      res.status(413).json({ error: 'Code payload exceeds the 50 KB sandbox execution limit.' });
      return;
    }

    // Verify caller is an assigned participant of an active session
    const { data: sessionRow, error: sessionError } = await auth.client
      .from('mentorship_sessions')
      .select('id, mentor_id, student_id, status')
      .eq('id', sessionId)
      .maybeSingle();

    if (
      sessionError ||
      !sessionRow ||
      (sessionRow.mentor_id !== auth.userId && sessionRow.student_id !== auth.userId)
    ) {
      res.status(403).json({
        error: 'Only assigned participants can execute code inside this session workspace.',
      });
      return;
    }

    if (sessionRow.status.toLowerCase() === 'cancelled') {
      res.status(403).json({ error: 'Code execution is disabled for cancelled sessions.' });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), EXECUTION_TIMEOUT_MS);
    const startedAt = Date.now();

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (env.codeExecutionApiKey) {
        headers.Authorization = `Bearer ${env.codeExecutionApiKey}`;
      }

      // Compatible with isolated Piston-style sandbox APIs (never executing untrusted code in Express)
      const sandboxResponse = await fetch(env.codeExecutionApiUrl, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          language: language === 'python' ? 'python' : 'javascript',
          version: '*',
          files: [
            {
              name: language === 'python' ? 'main.py' : 'index.js',
              content: code,
            },
          ],
          run_timeout: 3000,
          compile_timeout: 3000,
          run_memory_limit: 134_217_728,
        }),
      });

      const rawResult = (await sandboxResponse.json().catch(() => ({}))) as {
        run?: { stdout?: string; stderr?: string; code?: number; signal?: string };
        stdout?: string;
        stderr?: string;
        exitCode?: number;
        message?: string;
      };

      if (!sandboxResponse.ok) {
        res.status(502).json({
          error: rawResult.message ?? 'Sandbox execution service returned an error.',
        });
        return;
      }

      const stdout = String(rawResult.run?.stdout ?? rawResult.stdout ?? '').slice(0, 16_000);
      const stderr = String(rawResult.run?.stderr ?? rawResult.stderr ?? '').slice(0, 16_000);
      const exitCode = Number(rawResult.run?.code ?? rawResult.exitCode ?? 0);
      const timedOut = rawResult.run?.signal === 'SIGKILL' || rawResult.run?.signal === 'SIGTERM';

      res.json({
        stdout,
        stderr,
        exitCode,
        timedOut,
        executionTimeMs: Date.now() - startedAt,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.json({
          stdout: '',
          stderr: 'Execution timed out after 5 seconds.',
          exitCode: 124,
          timedOut: true,
          executionTimeMs: Date.now() - startedAt,
        });
        return;
      }

      res.status(502).json({
        error: 'Unable to reach isolated code execution sandbox.',
      });
    } finally {
      clearTimeout(timeout);
    }
  }
);
