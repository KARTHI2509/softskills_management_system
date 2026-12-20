import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { apiGet } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';

interface LeaderRow {
  name: string;
  department: string;
  placement_score: number;
  roll_no?: string;
}

export default function LeaderboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['aptitude', 'leaderboard'],
    queryFn: () => apiGet<{ success: boolean; leaderboard: LeaderRow[] }>('/aptitude/leaderboard')
  });

  if (isLoading) return <PageSkeleton />;
  const rows = data?.leaderboard ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Readiness Leaderboard</h1>
      <Card>
        <CardHeader title="Top Performers" action={<Trophy className="h-5 w-5 text-amber-500" />} />
        {rows.length === 0 ? (
          <EmptyState
            title="No leaderboard entries yet"
            description="Complete aptitude tests and mock interviews to climb the rankings."
          />
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.map((r, i) => (
              <div key={`${r.name}-${i}`} className="flex items-center justify-between py-3 text-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500/10 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    #{i + 1}
                  </span>
                  <div>
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-slate-500">{r.department}</p>
                  </div>
                </div>
                <Badge variant="success">{r.placement_score}%</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
