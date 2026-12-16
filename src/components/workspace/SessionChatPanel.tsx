import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { formatSessionTime } from '../../lib/utils';
import {
  createSessionChatController,
  type SessionChatController,
} from '../../services/chatService';
import type { ChatConnectionStatus, SessionMessage } from '../../types/workspace';
import { Avatar } from '../common/Avatar';
import { Button } from '../ui/button';

interface SessionChatPanelProps {
  sessionId: string;
  readOnly?: boolean;
  onSessionEnded?: (payload: { sessionId: string; endedBy: string; completedAt: string }) => void;
}

function getChatStatusLabel(status: ChatConnectionStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'connected':
      return {
        label: 'Live',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    case 'reconnecting':
      return {
        label: 'Reconnecting',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      };
    case 'read_only':
      return {
        label: 'Read-Only',
        className: 'border-slate-200 bg-slate-100 text-slate-700',
      };
    case 'disconnected':
      return {
        label: 'Offline',
        className: 'border-slate-200 bg-slate-100 text-slate-700',
      };
    case 'error':
      return {
        label: 'Error',
        className: 'border-rose-200 bg-rose-50 text-rose-800',
      };
    default:
      return {
        label: 'Connecting',
        className: 'border-blue-200 bg-blue-50 text-[#1E3A8A]',
      };
  }
}

export function SessionChatPanel({
  sessionId,
  readOnly = false,
  onSessionEnded,
}: SessionChatPanelProps) {
  const { user, session } = useAuth();
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [status, setStatus] = useState<ChatConnectionStatus>('connecting');
  const [serverReadOnly, setServerReadOnly] = useState(readOnly);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const controllerRef = useRef<SessionChatController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const onSessionEndedRef = useRef(onSessionEnded);
  onSessionEndedRef.current = onSessionEnded;

  const accessToken = session?.access_token ?? '';
  const userId = user?.id ?? '';

  useEffect(() => {
    setServerReadOnly(readOnly);
  }, [readOnly]);

  useEffect(() => {
    if (!userId || !accessToken) {
      setLoading(false);
      setStatus('error');
      setError('Authenticated session is required for real-time chat.');
      return;
    }

    setLoading(true);
    setError(null);
    setMessages([]);

    const controller = createSessionChatController({
      sessionId,
      userId,
      accessToken,
      readOnly,
      callbacks: {
        onStatusChange: setStatus,
        onHistoryLoaded: (history, isReadOnly) => {
          setMessages(history);
          setServerReadOnly(isReadOnly);
          setLoading(false);
        },
        onMessageReceived: (incoming) => {
          setMessages((prev) => {
            const exists = prev.some(
              (item) =>
                item.id === incoming.id ||
                (incoming.clientMessageId && item.clientMessageId === incoming.clientMessageId)
            );
            if (exists) return prev;
            return [...prev, incoming];
          });
        },
        onSessionEnded: (payload) => {
          setServerReadOnly(true);
          onSessionEndedRef.current?.(payload);
        },
        onError: setError,
      },
    });

    controllerRef.current = controller;

    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, [sessionId, userId, accessToken, readOnly]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const effectiveReadOnly = readOnly || serverReadOnly || status === 'read_only';
  const canSend =
    !effectiveReadOnly && status === 'connected' && !sending && Boolean(draft.trim());
  const statusMeta = getChatStatusLabel(effectiveReadOnly ? 'read_only' : status);

  async function submitCurrentDraft() {
    const trimmed = draft.trim();
    if (!trimmed || !controllerRef.current || effectiveReadOnly || sending) return;

    setSending(true);
    setError(null);
    try {
      await controllerRef.current.sendMessage(trimmed);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitCurrentDraft();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitCurrentDraft();
    }
  }

  return (
    <section
      aria-label="Real-time session chat"
      className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[#0F1B38] truncate">
              Session Chat
            </h2>
          </div>
          <p className="text-xs text-slate-500">Live 1-on-1 workspace messaging</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            role="status"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${statusMeta.className}`}
          >
            {effectiveReadOnly ? (
              <Lock className="h-3 w-3" aria-hidden="true" />
            ) : status === 'connected' ? (
              <Wifi className="h-3 w-3" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{statusMeta.label}</span>
          </span>

          {(status === 'disconnected' || status === 'error') && !effectiveReadOnly ? (
            <button
              type="button"
              onClick={() => controllerRef.current?.reconnect()}
              aria-label="Reconnect session chat"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div
        ref={scrollContainerRef}
        className="flex-1 space-y-3 overflow-y-auto p-4 min-h-[240px] max-h-[340px] bg-slate-50/50"
      >
        {loading ? (
          <div className="space-y-3">
            <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
            <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
            <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center px-4">
            <MessageSquare className="h-7 w-7 text-slate-300" aria-hidden="true" />
            <p className="mt-2 text-xs font-medium text-slate-700">No session messages yet</p>
            <p className="mt-1 text-xs text-slate-500">
              {effectiveReadOnly
                ? 'This session has ended with no chat messages.'
                : 'Share links, terminal snippets, or session notes with your partner.'}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.senderId === userId;
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isOwn ? 'flex-row-reverse' : ''}`}
              >
                <Avatar src={msg.senderAvatarUrl} name={msg.senderName} size="sm" />
                <div
                  className={`max-w-[82%] rounded-xl border px-3 py-2 text-sm ${
                    isOwn
                      ? 'border-blue-700 bg-[#0F1B38] text-white'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                    <span className={`font-semibold ${isOwn ? 'text-blue-200' : 'text-[#0F1B38]'}`}>
                      {isOwn ? 'You' : msg.senderName}
                    </span>
                    <span
                      className={`capitalize ${isOwn ? 'text-slate-300' : 'text-slate-500'}`}
                    >
                      {msg.senderRole}
                    </span>
                    <span
                      className={`tabular-nums ${isOwn ? 'text-slate-300' : 'text-slate-400'}`}
                    >
                      {formatSessionTime(msg.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                    {msg.content}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
      >
        <textarea
          rows={1}
          maxLength={2000}
          aria-label="Type a session chat message"
          placeholder={
            effectiveReadOnly
              ? 'Session closed — chat is read-only'
              : status !== 'connected'
                ? 'Waiting for chat connection...'
                : 'Write a message (Enter to send)...'
          }
          value={draft}
          disabled={effectiveReadOnly || status !== 'connected' || sending}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          className="max-h-24 min-h-[38px] flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:bg-slate-50 disabled:text-slate-500"
        />
        <Button
          type="submit"
          variant="primary"
          size="icon"
          aria-label="Send message"
          disabled={!canSend}
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </section>
  );
}
