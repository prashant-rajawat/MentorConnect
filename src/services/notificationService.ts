import type { AppNotification } from '../types/workspace';

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim() ?? '';
  return configured ? configured.replace(/\/$/, '') : '';
}

export interface NotificationsResponse {
  notifications: AppNotification[];
  unreadCount: number;
  migrationRequired: boolean;
}

export const notificationService = {
  async listNotifications(accessToken: string): Promise<NotificationsResponse> {
    const response = await fetch(`${getApiBaseUrl()}/api/notifications`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const payload = (await response.json().catch(() => ({}))) as {
      notifications?: AppNotification[];
      unreadCount?: number;
      migrationRequired?: boolean;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? 'Unable to load notifications.');
    }

    return {
      notifications: payload.notifications ?? [],
      unreadCount: payload.unreadCount ?? 0,
      migrationRequired: Boolean(payload.migrationRequired),
    };
  },

  async markAsRead(accessToken: string, notificationId: string): Promise<AppNotification> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/notifications/${encodeURIComponent(notificationId)}/read`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      notification?: AppNotification;
      error?: string;
    };

    if (!response.ok || !payload.notification) {
      throw new Error(payload.error ?? 'Unable to mark notification as read.');
    }

    return payload.notification;
  },

  async markAllAsRead(accessToken: string): Promise<void> {
    const response = await fetch(`${getApiBaseUrl()}/api/notifications/read-all`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload.error ?? 'Unable to mark all notifications as read.');
    }
  },
};
