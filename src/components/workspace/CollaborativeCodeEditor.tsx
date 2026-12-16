import Editor, { type OnMount } from '@monaco-editor/react';
import {
  AlertCircle,
  Code2,
  Lock,
  Play,
  RefreshCw,
  Save,
  Terminal,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type * as monacoEditor from 'monaco-editor';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MonacoBinding } from 'y-monaco';
import { useAuth } from '../../hooks/useAuth';
import { ensureMonacoSetup } from '../../lib/monacoSetup';
import { formatSessionTime } from '../../lib/utils';
import {
  codeExecutionService,
  type CodeExecutionStatus,
} from '../../services/codeExecutionService';
import {
  createCollaborationSession,
  type CollaborationSessionController,
} from '../../services/collaborationService';
import type { CodeLanguage } from '../../types/database';
import type {
  CodeExecutionResult,
  CollaborationStatus,
  CollaboratorInfo,
  RemoteCursorState,
} from '../../types/workspace';
import { Button } from '../ui/button';

ensureMonacoSetup();

interface CollaborativeCodeEditorProps {
  sessionId: string;
  sessionTitle: string;
  readOnly?: boolean;
}

function escapeCssContent(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n]/g, ' ')
    .slice(0, 32);
}

function sanitizeCssColor(color: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#2563EB';
}

function getStatusMeta(status: CollaborationStatus) {
  switch (status) {
    case 'connected':
      return {
        label: 'Live Sync Connected',
        badgeClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
        dotClass: 'bg-emerald-400',
      };
    case 'reconnecting':
      return {
        label: 'Reconnecting...',
        badgeClass: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
        dotClass: 'bg-amber-400 animate-pulse',
      };
    case 'disconnected':
      return {
        label: 'Disconnected',
        badgeClass: 'border-slate-400/30 bg-slate-500/20 text-slate-200',
        dotClass: 'bg-slate-400',
      };
    case 'read_only':
      return {
        label: 'Read-Only Mode',
        badgeClass: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
        dotClass: 'bg-blue-400',
      };
    case 'error':
      return {
        label: 'Connection Error',
        badgeClass: 'border-red-400/30 bg-red-500/15 text-red-200',
        dotClass: 'bg-red-400',
      };
    case 'connecting':
    default:
      return {
        label: 'Connecting...',
        badgeClass: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
        dotClass: 'bg-blue-400 animate-pulse',
      };
  }
}

export function CollaborativeCodeEditor({
  sessionId,
  sessionTitle,
  readOnly = false,
}: CollaborativeCodeEditorProps) {
  const { user, profile, session } = useAuth();

  const [status, setStatus] = useState<CollaborationStatus>('connecting');
  const [language, setLanguage] = useState<CodeLanguage>('javascript');
  const [serverCanEdit, setServerCanEdit] = useState(false);
  const [participants, setParticipants] = useState<CollaboratorInfo[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<RemoteCursorState[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRoomReady, setIsRoomReady] = useState(false);
  const [lineCount, setLineCount] = useState(1);

  const [sandboxStatus, setSandboxStatus] = useState<CodeExecutionStatus | null>(null);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<CodeExecutionResult | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);

  const editorRef = useRef<monacoEditor.editor.IStandaloneCodeEditor | null>(null);
  const controllerRef = useRef<CollaborationSessionController | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  const accessTokenRef = useRef<string>(session?.access_token ?? '');
  accessTokenRef.current = session?.access_token ?? '';

  const effectiveReadOnly = readOnly || !serverCanEdit || status !== 'connected';

  useEffect(() => {
    let active = true;
    codeExecutionService
      .getStatus()
      .then((res) => {
        if (active) setSandboxStatus(res);
      })
      .catch(() => {
        if (active) {
          setSandboxStatus({
            configured: false,
            supportedLanguages: ['javascript', 'python'],
            mode: 'disabled',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const attachBinding = useCallback(() => {
    const editor = editorRef.current;
    const controller = controllerRef.current;
    const model = editor?.getModel();

    if (!editor || !controller || !model) {
      return;
    }

    if (bindingRef.current) {
      bindingRef.current.destroy();
      bindingRef.current = null;
    }

    bindingRef.current = new MonacoBinding(
      controller.yText,
      model as unknown as ConstructorParameters<typeof MonacoBinding>[1],
      new Set([
        editor as unknown as ConstructorParameters<typeof MonacoBinding>[2] extends Set<infer T> | undefined
          ? T
          : never,
      ]),
      controller.awareness
    );

    setLineCount(model.getLineCount());
  }, []);

  useEffect(() => {
    const accessToken = accessTokenRef.current;
    if (!user || !profile || !accessToken) {
      setStatus('error');
      setErrorMessage('Authenticated session token is required to open collaborative editor.');
      return;
    }

    setIsRoomReady(false);
    setErrorMessage(null);
    setStatus('connecting');

    const controller = createCollaborationSession({
      sessionId,
      userId: user.id,
      displayName: profile.displayName || user.email || 'Participant',
      role: profile.role,
      accessToken,
      callbacks: {
        onStatusChange: (nextStatus) => {
          setStatus(nextStatus);
        },
        onLanguageChange: (nextLanguage) => {
          setLanguage(nextLanguage);
        },
        onParticipantsChange: (nextParticipants) => {
          setParticipants(nextParticipants);
        },
        onAwarenessChange: (nextCursors) => {
          setRemoteCursors(nextCursors);
        },
        onSaved: (updatedAt) => {
          setLastSavedAt(updatedAt);
        },
        onError: (msg) => {
          setErrorMessage(msg);
        },
        onReady: ({ canEdit, language: roomLang, updatedAt }) => {
          setServerCanEdit(canEdit);
          setLanguage(roomLang);
          if (updatedAt) {
            setLastSavedAt(updatedAt);
          }
          setIsRoomReady(true);
        },
      },
    });

    controllerRef.current = controller;

    const handleYTextChange = () => {
      const model = editorRef.current?.getModel();
      if (model) {
        setLineCount(model.getLineCount());
      } else {
        setLineCount(Math.max(1, controller.yText.toString().split('\n').length));
      }
    };
    controller.yText.observe(handleYTextChange);

    attachBinding();

    return () => {
      controller.yText.unobserve(handleYTextChange);
      if (bindingRef.current) {
        bindingRef.current.destroy();
        bindingRef.current = null;
      }
      controller.destroy();
      controllerRef.current = null;
    };
  }, [sessionId, user?.id, profile?.displayName, profile?.role, attachBinding]);

  const handleEditorMount: OnMount = useCallback(
    (editor) => {
      editorRef.current = editor;
      attachBinding();
    },
    [attachBinding]
  );

  async function handleRunInSandbox() {
    setSandboxOpen(true);
    setExecutionError(null);
    setExecutionResult(null);

    if (!sandboxStatus?.configured) {
      return;
    }

    const token = accessTokenRef.current;
    const code = controllerRef.current?.yText.toString() ?? editorRef.current?.getValue() ?? '';
    if (!token || !code.trim()) {
      setExecutionError('Enter code in the editor before running in the sandbox.');
      return;
    }

    setExecuting(true);
    try {
      const result = await codeExecutionService.executeCode(sessionId, token, language, code);
      setExecutionResult(result);
    } catch (err) {
      setExecutionError(err instanceof Error ? err.message : 'Sandbox execution failed.');
    } finally {
      setExecuting(false);
    }
  }

  const remoteCursorCss = useMemo(() => {
    const baseRules = `
      .yRemoteSelection {
        background-color: rgba(59, 130, 246, 0.22);
      }
      .yRemoteSelectionHead {
        position: relative;
        border-left: 2px solid #2563eb;
        border-top: 2px solid #2563eb;
        border-bottom: 2px solid #2563eb;
        box-sizing: border-box;
      }
      .yRemoteSelectionHead::after {
        position: absolute;
        top: -18px;
        left: -2px;
        padding: 1px 6px;
        border-radius: 4px 4px 4px 0;
        font-size: 10px;
        font-weight: 600;
        line-height: 14px;
        white-space: nowrap;
        color: #ffffff;
        background-color: #2563eb;
        pointer-events: none;
        z-index: 20;
      }
    `;

    const perClientRules = remoteCursors
      .map((cursor) => {
        const safeColor = sanitizeCssColor(cursor.color);
        const safeName = escapeCssContent(cursor.displayName);
        return `
          .yRemoteSelection-${cursor.clientId} {
            background-color: ${safeColor}33;
          }
          .yRemoteSelectionHead-${cursor.clientId} {
            border-left-color: ${safeColor};
            border-top-color: ${safeColor};
            border-bottom-color: ${safeColor};
          }
          .yRemoteSelectionHead-${cursor.clientId}::after {
            content: "${safeName}";
            background-color: ${safeColor};
          }
        `;
      })
      .join('\n');

    return `${baseRules}\n${perClientRules}`;
  }, [remoteCursors]);

  const statusMeta = getStatusMeta(readOnly ? 'read_only' : status);

  return (
    <section
      aria-label="Collaborative session code editor"
      className="flex min-h-[580px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-[#091124] text-slate-100 shadow-sm"
    >
      <style>{remoteCursorCss}</style>

      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0F1B38] px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Code2 className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
          <span className="truncate font-mono text-xs font-semibold text-white">
            workspace.{language === 'python' ? 'py' : 'js'}
          </span>
          <span className="hidden sm:inline truncate text-xs text-slate-400">
            · {sessionTitle}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${statusMeta.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
            {status === 'disconnected' || status === 'error' ? (
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : readOnly || status === 'read_only' ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{statusMeta.label}</span>
          </div>

          {(status === 'disconnected' || status === 'error') && !readOnly ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => controllerRef.current?.reconnect()}
              className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Reconnect
            </Button>
          ) : null}

          <select
            aria-label="Select editor language"
            value={language}
            disabled={effectiveReadOnly || !isRoomReady}
            onChange={(e) => {
              const nextLang: CodeLanguage =
                e.target.value === 'python' ? 'python' : 'javascript';
              controllerRef.current?.setLanguage(nextLang);
            }}
            className="rounded-md border border-white/15 bg-[#091124] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:opacity-60"
          >
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRunInSandbox()}
            disabled={executing || !isRoomReady}
            title={
              sandboxStatus?.configured
                ? 'Execute code in isolated external sandbox'
                : 'Sandbox runner is not configured on this server'
            }
            className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {executing ? 'Running...' : 'Run Code'}
          </Button>

          <Button
            type="button"
            variant="accent"
            size="sm"
            onClick={() => controllerRef.current?.saveNow()}
            disabled={effectiveReadOnly || !isRoomReady}
            className="whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Snapshot
          </Button>
        </div>
      </div>

      {/* Active Collaborators Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0C162E] px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <Users className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
            Active Collaborators:
          </span>
          {participants.length === 0 ? (
            <span className="text-slate-400">Waiting for session room...</span>
          ) : (
            Array.from(new Map(participants.map((p) => [p.userId, p])).values()).map(
              (participant) => (
                <span
                  key={participant.userId}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-slate-100"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      participant.role === 'mentor' ? 'bg-blue-600' : 'bg-teal-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-medium">{participant.displayName}</span>
                  <span className="text-[11px] uppercase tracking-wide text-slate-400">
                    {participant.role}
                  </span>
                </span>
              )
            )
          )}
        </div>

        <span className="text-slate-400">
          {effectiveReadOnly ? 'Read-only access' : 'Real-time Yjs CRDT active'}
        </span>
      </div>

      {/* Error Alert Banner */}
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-red-400/30 bg-red-950/70 px-4 py-2 text-xs text-red-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {/* Monaco Editor Surface */}
      <div className="relative flex-1 min-h-[420px]">
        {!isRoomReady && status === 'connecting' ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#091124]/90">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
              <p className="text-xs font-medium text-slate-300">
                Joining collaborative code room and loading session snapshot...
              </p>
            </div>
          </div>
        ) : null}

        <Editor
          height="440px"
          theme="vs-dark"
          path={`inmemory://mentorconnect/${sessionId}`}
          language={language}
          defaultValue=""
          onMount={handleEditorMount}
          loading={
            <div className="flex h-[440px] items-center justify-center bg-[#091124] text-xs text-slate-400">
              Initializing Monaco Editor...
            </div>
          }
          options={{
            readOnly: effectiveReadOnly,
            automaticLayout: true,
            minimap: { enabled: false },
            fontSize: 14,
            fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            tabSize: language === 'python' ? 4 : 2,
            insertSpaces: true,
            wordWrap: 'on',
            padding: { top: 16, bottom: 16 },
            renderLineHighlight: 'all',
            cursorBlinking: 'smooth',
            smoothScrolling: true,
          }}
        />
      </div>

      {/* Phase 12: Sandboxed Code Output Drawer */}
      {sandboxOpen ? (
        <div className="border-t border-white/15 bg-[#060C1A] px-4 py-3 text-xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <Terminal className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
              Isolated Sandbox Output
            </span>
            <button
              type="button"
              onClick={() => setSandboxOpen(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          {!sandboxStatus?.configured ? (
            <p className="mt-2.5 text-slate-300 leading-relaxed">
              Sandboxed code execution is <span className="font-semibold text-white">disabled</span>{' '}
              because <code className="font-mono text-blue-300">CODE_EXECUTION_API_URL</code> is not
              configured on the backend. MentorConnect never runs arbitrary code inside the main API
              process.
            </p>
          ) : executing ? (
            <p className="mt-2.5 text-slate-300">Running inside isolated sandbox container...</p>
          ) : executionError ? (
            <p className="mt-2.5 text-rose-300">{executionError}</p>
          ) : executionResult ? (
            <div className="mt-2.5 space-y-2 font-mono">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                <span>Exit code: {executionResult.exitCode}</span>
                {typeof executionResult.executionTimeMs === 'number' ? (
                  <span>Duration: {executionResult.executionTimeMs} ms</span>
                ) : null}
                {executionResult.timedOut ? (
                  <span className="text-amber-300">Execution timed out</span>
                ) : null}
              </div>
              {executionResult.stdout ? (
                <pre className="max-h-36 overflow-auto rounded bg-black/40 p-2.5 text-emerald-300 whitespace-pre-wrap">
                  {executionResult.stdout}
                </pre>
              ) : null}
              {executionResult.stderr ? (
                <pre className="max-h-36 overflow-auto rounded bg-rose-950/50 p-2.5 text-rose-200 whitespace-pre-wrap">
                  {executionResult.stderr}
                </pre>
              ) : null}
              {!executionResult.stdout && !executionResult.stderr ? (
                <p className="text-slate-400">Program exited with no stdout or stderr output.</p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Footer Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0F1B38]/90 px-4 py-2 text-xs text-slate-300">
        <span>
          {effectiveReadOnly
            ? 'Editing disabled · Session is closed or read-only'
            : lastSavedAt
              ? `Synced to Supabase at ${formatSessionTime(lastSavedAt)} (debounced auto-save)`
              : 'Debounced auto-save enabled · Changes persist to session_code'}
        </span>
        <span className="font-mono tabular-nums">
          {language === 'python' ? 'Python' : 'JavaScript'} · {lineCount}{' '}
          {lineCount === 1 ? 'line' : 'lines'}
        </span>
      </div>
    </section>
  );
}
