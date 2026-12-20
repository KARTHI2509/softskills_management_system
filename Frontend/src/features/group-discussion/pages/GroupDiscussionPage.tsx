import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';
import { useAuth } from '../../auth/context/AuthContext';

interface GDItem {
  gd_id: string;
  topic: string;
  date: string;
}

export default function GroupDiscussionPage() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();

  const [newTopic, setNewTopic] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('Remote work vs Hybrid work');
  const [argument, setArgument] = useState('');
  const [coachFeedback, setCoachFeedback] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['gd', 'list'],
    queryFn: () => apiGet<{ success: boolean; discussions: GDItem[] }>('/group-discussion/list')
  });

  const createMutation = useMutation({
    mutationFn: () => apiPost('/group-discussion/create', { topic: newTopic }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['gd', 'list'] });
      setNewTopic('');
      toast.success('Group discussion topic created!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const coachMutation = useMutation({
    mutationFn: () =>
      apiPost<{ success: boolean; feedback?: string; counterArgument?: string }>(
        '/group-discussion/ai-coach',
        { topic: selectedTopic, argument }
      ),
    onSuccess: (res) => {
      setCoachFeedback(res.feedback || res.counterArgument || 'Feedback generated.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const discussions = data?.discussions ?? [];
  const canCreate = user?.role === 'FACULTY' || user?.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Group Discussion</h1>

      {canCreate && (
        <Card>
          <CardHeader title="Create GD Topic" />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="flex flex-wrap gap-3"
          >
            <div className="flex-1 min-w-[220px]">
              <Input
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="e.g. Impact of AI on entry-level engineering roles"
                required
              />
            </div>
            <Button type="submit" loading={createMutation.isPending}>
              Create Topic
            </Button>
          </form>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Active Topics" action={<Users className="h-5 w-5 text-indigo-500" />} />
          {discussions.length === 0 ? (
            <EmptyState
              title="No scheduled GD topics"
              description="Practice with the AI GD Coach on the right or wait for faculty topics."
            />
          ) : (
            <ul className="space-y-2">
              {discussions.map((d) => (
                <li key={d.gd_id}>
                  <button
                    type="button"
                    onClick={() => setSelectedTopic(d.topic)}
                    className="w-full rounded-xl border border-slate-200 p-3 text-left text-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  >
                    <p className="font-medium">{d.topic}</p>
                    <p className="text-xs text-slate-500">{new Date(d.date).toLocaleDateString()}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-4">
          <CardHeader title="AI GD Coach" description={`Topic: ${selectedTopic}`} />
          <textarea
            rows={4}
            value={argument}
            onChange={(e) => setArgument(e.target.value)}
            placeholder="Draft your opening argument or rebuttal..."
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <Button
            loading={coachMutation.isPending}
            disabled={!argument.trim()}
            onClick={() => coachMutation.mutate()}
          >
            Get AI Counter-Argument & Score
          </Button>
          {coachFeedback && (
            <div className="whitespace-pre-wrap rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-4 text-sm">
              {coachFeedback}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
