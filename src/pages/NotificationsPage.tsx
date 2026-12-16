import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bell, Check, CheckCheck } from 'lucide-react';
import { ConfigurationNotice } from '../components/common/ConfigurationNotice';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { useNotifications } from '../contexts/NotificationContext';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { formatSessionDate, formatSessionTime } from '../lib/utils';

export function NotificationsPage() {
  const { profile } = useAuth();
  const {
    notifications,
    unreadCount,
    loading,
    migrationRequired,
    error,
    refresh,
    markAsRead,
    markAllAsRead,
  } = useNotifications();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const roleView = profile?.role === 'mentor' ? 'mentor' : 'student';
  const visible =
    filter === 'unread' ? notifications.filter((item) => !item.isRead) : notifications;

  return (
    <DashboardLayout
      roleView={roleView}
      breadcrumb="Dashboard / Notifications"
      headerAction={
        <div className="flex items-center gap-2">
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void markAllAsRead()}
              className="whitespace-nowrap"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            className="whitespace-nowrap"
          >
            Refresh
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-blue-700">Activity Feed</p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl">
              Notifications
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              In-app updates for mentorship requests, scheduled sessions, live chat, and feedback.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 shrink-0">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#0F1B38] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === 'unread'
                  ? 'bg-[#0F1B38] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
        </div>

        {migrationRequired ? (
          <ConfigurationNotice
            title="Apply SQL migration to enable notifications"
            description="Run backend/supabase/migrations/20261215_mentorconnect_complete.sql in Supabase SQL Editor to persist notification history."
          />
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        ) : null}

        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle>Notification History</CardTitle>
            <CardDescription>
              Real-time events delivered inside MentorConnect.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            {loading ? (
              <div className="space-y-3 py-4">
                <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
              </div>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Bell className="h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="mt-3 font-display text-base font-semibold text-[#0F1B38]">
                  {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {filter === 'unread'
                    ? 'Switch to All to review earlier activity.'
                    : 'Mentorship requests, schedule updates, and messages will appear here.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visible.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center ${
                      item.isRead ? '' : 'bg-blue-50/30 -mx-6 px-6'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span className="font-medium capitalize text-blue-700">
                          {item.type.replace(/_/g, ' ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {formatSessionDate(item.createdAt)} at {formatSessionTime(item.createdAt)}
                        </span>
                        {!item.isRead ? (
                          <span className="font-semibold text-[#0F1B38]">· Unread</span>
                        ) : null}
                      </div>
                      <p className="font-display text-sm font-semibold text-[#0F1B38]">
                        {item.title}
                      </p>
                      <p className="text-sm text-slate-600">{item.body}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!item.isRead ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void markAsRead(item.id)}
                          className="whitespace-nowrap"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark Read
                        </Button>
                      ) : null}

                      {item.link ? (
                        <Link to={item.link} onClick={() => !item.isRead && void markAsRead(item.id)}>
                          <Button variant="primary" size="sm" className="whitespace-nowrap">
                            Open
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
