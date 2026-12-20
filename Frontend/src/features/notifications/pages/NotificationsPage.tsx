import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPut } from '../../../shared/api/client';
import { Card } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';

interface NotificationItem {
  notification_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export default function NotificationsPage() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () =>
      apiGet<{ success: boolean; notifications: NotificationItem[] }>('/notifications')
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiPut('/notifications/mark-all-read'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] })
  });

  const readMutation = useMutation({
    mutationFn: (id: string) => apiPut(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] })
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/notifications/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] })
  });

  if (isLoading) return <PageSkeleton />;
  const items = data?.notifications ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Notifications</h1>
        {items.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => markAllMutation.mutate()}>
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="You're all caught up"
          description="New alerts for interviews, tasks, and evaluations will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card
              key={n.notification_id}
              className={`flex items-center justify-between gap-4 p-4 ${
                !n.is_read ? 'border-indigo-500/40 bg-indigo-500/5' : ''
              }`}
            >
              <div>
                <p className="text-sm font-medium">{n.message}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {new Date(n.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {!n.is_read && (
                  <Button size="sm" variant="ghost" onClick={() => readMutation.mutate(n.notification_id)}>
                    Read
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete notification"
                  onClick={() => deleteMutation.mutate(n.notification_id)}
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
