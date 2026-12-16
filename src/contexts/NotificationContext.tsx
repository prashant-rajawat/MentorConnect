import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../hooks/useAuth';
import { notificationService } from '../services/notificationService';
import {
  acquireUserNotificationSocket,
  releaseUserNotificationSocket,
} from '../services/socketService';
import type { AppNotification } from '../types/workspace';

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  migrationRequired: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, session } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accessToken = session?.access_token ?? '';
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const refresh = useCallback(async () => {
    const token = accessTokenRef.current;
    if (!user || !token) {
      setNotifications([]);
      setMigrationRequired(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await notificationService.listNotifications(token);
      setNotifications(result.notifications);
      setMigrationRequired(result.migrationRequired);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || !accessToken) {
      setNotifications([]);
      setMigrationRequired(false);
      return;
    }

    void refresh();

    const socket = acquireUserNotificationSocket(user.id, accessToken);
    const handleNewNotification = (incoming: AppNotification) => {
      if (incoming.userId !== user.id) return;
      setNotifications((prev) => {
        if (prev.some((item) => item.id === incoming.id)) {
          return prev;
        }
        return [incoming, ...prev].slice(0, 60);
      });
    };

    socket.on('notification:new', handleNewNotification);

    return () => {
      socket.off('notification:new', handleNewNotification);
      releaseUserNotificationSocket(socket);
    };
  }, [user, accessToken, refresh]);

  const markAsRead = useCallback(async (notificationId: string) => {
    const token = accessTokenRef.current;
    if (!token) return;

    setNotifications((prev) =>
      prev.map((item) => (item.id === notificationId ? { ...item, isRead: true } : item))
    );

    try {
      await notificationService.markAsRead(token, notificationId);
    } catch {
      // Revert cleanly on next refresh if server update failed
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    const token = accessTokenRef.current;
    if (!token) return;

    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    try {
      await notificationService.markAllAsRead(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notifications as read.');
      await refresh();
    }
  }, [refresh]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      unreadCount,
      loading,
      migrationRequired,
      error,
      refresh,
      markAsRead,
      markAllAsRead,
    }),
    [notifications, unreadCount, loading, migrationRequired, error, refresh, markAsRead, markAllAsRead]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider.');
  }
  return ctx;
}
