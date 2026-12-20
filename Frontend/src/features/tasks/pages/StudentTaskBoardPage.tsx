import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck } from 'lucide-react';
import { apiGet, apiPut, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface AssignedTask {
  task_id: string;
  title: string;
  description: string;
  task_type: string;
  due_date: string | null;
  status: string;
  score: number | null;
  feedback: string | null;
  submission_text: string | null;
}

export default function StudentTaskBoardPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['student', 'my-tasks'],
    queryFn: () => apiGet<{ success: boolean; tasks: AssignedTask[] }>('/student/my-tasks')
  });

  const submitMutation = useMutation({
    mutationFn: ({ taskId, text }: { taskId: string; text: string }) =>
      apiPut(`/student/my-tasks/${taskId}/submit`, { submission_text: text }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student', 'my-tasks'] });
      toast.success('Task submitted!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const tasks = data?.tasks ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Assigned Tasks</h1>
      {tasks.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="No tasks assigned yet"
          description="Tasks assigned by your faculty mentor will appear here."
        />
      ) : (
        <div className="space-y-4">
          {tasks.map((t) => (
            <Card key={t.task_id}>
              <CardHeader
                title={t.title}
                description={t.description}
                action={
                  <Badge variant={t.status === 'EVALUATED' ? 'success' : 'info'}>{t.status}</Badge>
                }
              />
              {t.status === 'EVALUATED' ? (
                <div className="rounded-xl bg-emerald-500/10 p-3 text-sm">
                  <p className="font-semibold">Score: {t.score}/100</p>
                  {t.feedback && <p className="mt-1 text-slate-600 dark:text-slate-300">{t.feedback}</p>}
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    rows={3}
                    value={drafts[t.task_id] ?? t.submission_text ?? ''}
                    onChange={(e) => setDrafts((p) => ({ ...p, [t.task_id]: e.target.value }))}
                    placeholder="Write your submission or paste resource link..."
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                  <Button
                    size="sm"
                    loading={submitMutation.isPending}
                    onClick={() =>
                      submitMutation.mutate({
                        taskId: t.task_id,
                        text: drafts[t.task_id] ?? t.submission_text ?? ''
                      })
                    }
                  >
                    Submit Task
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
