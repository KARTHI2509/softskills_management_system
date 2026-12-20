import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { apiGet } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';

export default function ReportsPage() {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');

  const { data, isLoading } = useQuery({
    queryKey: ['reports', period],
    queryFn: () => apiGet<{ success: boolean; report: Record<string, unknown> }>(`/reports/${period}`)
  });

  if (isLoading) return <PageSkeleton />;
  const report = data?.report;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Performance Reports</h1>
        <div className="flex gap-2">
          {(['weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-xl px-4 py-2 text-sm font-medium capitalize ${
                period === p
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-300 dark:border-slate-700'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {!report ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No report data yet"
          description="Complete assessments and sessions to generate your report."
        />
      ) : (
        <Card>
          <CardHeader title={`${period === 'weekly' ? 'Weekly' : 'Monthly'} Readiness Summary`} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(report).map(([k, v]) => (
              <div
                key={k}
                className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <p className="text-xs font-medium uppercase text-slate-500">
                  {k.replace(/([A-Z])/g, ' $1')}
                </p>
                <p className="mt-1 text-xl font-bold">
                  {typeof v === 'object' ? JSON.stringify(v) : String(v ?? 0)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
