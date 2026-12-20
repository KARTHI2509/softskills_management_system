import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Code2 } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface Challenge {
  challenge_id: string;
  title: string;
  description: string;
  difficulty: string;
}

export default function CodingArenaPage() {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string>('');
  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState('function solve(input) {\n  return input;\n}');
  const [output, setOutput] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['coding', 'challenges'],
    queryFn: () => apiGet<{ success: boolean; challenges: Challenge[] }>('/coding/challenges')
  });

  const runMutation = useMutation({
    mutationFn: () =>
      apiPost<{ success: boolean; feedback?: string; passed?: number; total?: number }>(
        '/coding/run',
        { challengeId: selectedId || challenges[0]?.challenge_id, language, code }
      ),
    onSuccess: (res) => {
      setOutput(res.feedback || `Passed ${res.passed ?? 0}/${res.total ?? 0} test cases.`);
      toast.success('Code evaluated!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const challenges = data?.challenges ?? [];
  const active = challenges.find((c) => c.challenge_id === selectedId) || challenges[0];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Coding Arena</h1>
      {challenges.length === 0 ? (
        <EmptyState
          icon={<Code2 className="h-6 w-6" />}
          title="No coding challenges available"
          description="Challenges will appear once seeded or added."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="space-y-2 lg:col-span-1">
            <CardHeader title="Challenges" />
            {challenges.map((c) => (
              <button
                key={c.challenge_id}
                type="button"
                onClick={() => {
                  setSelectedId(c.challenge_id);
                  setOutput(null);
                }}
                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-sm ${
                  active?.challenge_id === c.challenge_id
                    ? 'border-indigo-600 bg-indigo-500/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <span className="font-medium">{c.title}</span>
                <Badge variant="info">{c.difficulty}</Badge>
              </button>
            ))}
          </Card>

          <Card className="space-y-4 lg:col-span-2">
            <CardHeader title={active.title} description={active.description} />
            <select
              aria-label="Programming language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
            </select>
            <textarea
              rows={10}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs text-emerald-300"
            />
            <Button loading={runMutation.isPending} onClick={() => runMutation.mutate()}>
              Run Test Cases
            </Button>
            {output && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
                {output}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
