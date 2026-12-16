import type { CodeLanguage } from '../types/database';
import type { CodeExecutionResult } from '../types/workspace';

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim() ?? '';
  return configured ? configured.replace(/\/$/, '') : '';
}

export interface CodeExecutionStatus {
  configured: boolean;
  supportedLanguages: CodeLanguage[];
  mode: 'external_sandbox' | 'disabled';
}

export const codeExecutionService = {
  async getStatus(): Promise<CodeExecutionStatus> {
    const response = await fetch(`${getApiBaseUrl()}/api/code-execution/status`);
    if (!response.ok) {
      return {
        configured: false,
        supportedLanguages: ['javascript', 'python'],
        mode: 'disabled',
      };
    }

    const payload = (await response.json()) as Partial<CodeExecutionStatus>;
    return {
      configured: Boolean(payload.configured),
      supportedLanguages: payload.supportedLanguages ?? ['javascript', 'python'],
      mode: payload.configured ? 'external_sandbox' : 'disabled',
    };
  },

  async executeCode(
    sessionId: string,
    accessToken: string,
    language: CodeLanguage,
    code: string
  ): Promise<CodeExecutionResult> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/code-execution/sessions/${encodeURIComponent(sessionId)}/execute`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ language, code }),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as Partial<CodeExecutionResult> & {
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? 'Unable to execute code in sandbox.');
    }

    return {
      stdout: payload.stdout ?? '',
      stderr: payload.stderr ?? '',
      exitCode: typeof payload.exitCode === 'number' ? payload.exitCode : 0,
      timedOut: Boolean(payload.timedOut),
      executionTimeMs: payload.executionTimeMs,
    };
  },
};
