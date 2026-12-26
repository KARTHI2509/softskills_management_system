import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Briefcase } from 'lucide-react';
import { apiGet } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';

interface EligibleStudent {
  user_id: string;
  name: string;
  email: string;
  department: string;
  roll_no: string;
  cgpa: number;
  placement_score: number;
}

interface DeptStat {
  department: string;
  student_count: number | string;
  avg_placement_score: number | string;
  avg_cgpa: number | string;
}

interface PlacementSummary {
  totalRegistered: number;
  placementReady: number;
  needsTraining: number;
  topDepartment: string;
  scheduledInterviews: number;
}

export default function PlacementDashboardPage() {
  const [minScore, setMinScore] = useState(60);
  const [minCgpa, setMinCgpa] = useState(7.0);

  const { data: analyticsData, isLoading: loadingAnalytics } = useQuery({
    queryKey: ['placement', 'analytics'],
    queryFn: () => apiGet<{ success: boolean; summary: PlacementSummary }>('/placement/analytics')
  });

  const { data: eligibleData, isLoading: loadingEligible } = useQuery({
    queryKey: ['placement', 'eligible', minScore, minCgpa],
    queryFn: () =>
      apiGet<{ success: boolean; students: EligibleStudent[] }>('/placement/eligible', {
        minScore,
        minCgpa
      })
  });

  const { data: deptData, isLoading: loadingDept } = useQuery({
    queryKey: ['placement', 'department-comparison'],
    queryFn: () =>
      apiGet<{ success: boolean; comparison: DeptStat[] }>('/placement/department-comparison')
  });

  if (loadingEligible || loadingDept || loadingAnalytics) return <PageSkeleton />;

  const summary = analyticsData?.summary;
  const students = eligibleData?.students ?? [];
  const departments = deptData?.comparison ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Placement Hub</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Filter placement-eligible candidates and compare department readiness.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            Min Score:
            <input
              type="number"
              min={0}
              max={100}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value) || 0)}
              className="w-20 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            Min CGPA:
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={minCgpa}
              onChange={(e) => setMinCgpa(Number(e.target.value) || 0)}
              className="w-20 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <span className="text-xs font-medium uppercase text-slate-500">Total Students</span>
            <p className="mt-2 text-3xl font-bold">{summary.totalRegistered}</p>
          </Card>
          <Card>
            <span className="text-xs font-medium uppercase text-slate-500">Placement Ready (≥80%)</span>
            <p className="mt-2 text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {summary.placementReady}
            </p>
          </Card>
          <Card>
            <span className="text-xs font-medium uppercase text-slate-500">Needs Training</span>
            <p className="mt-2 text-3xl font-bold text-amber-600 dark:text-amber-400">
              {summary.needsTraining}
            </p>
          </Card>
          <Card>
            <span className="text-xs font-medium uppercase text-slate-500">Top Department</span>
            <p className="mt-2 text-2xl font-bold">{summary.topDepartment}</p>
            <p className="mt-1 text-xs text-slate-500">
              {summary.scheduledInterviews} scheduled interview(s)
            </p>
          </Card>
        </div>
      )}

      {departments.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          {departments.map((d) => (
            <Card key={d.department}>
              <span className="text-xs font-medium uppercase text-slate-500">{d.department}</span>
              <p className="mt-2 text-2xl font-bold">
                {Math.round(Number(d.avg_placement_score || 0))}% avg
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {d.student_count} students · CGPA {Number(d.avg_cgpa || 0).toFixed(2)}
              </p>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader
          title="Eligible Candidates"
          description={`Students meeting CGPA >= ${minCgpa.toFixed(1)} and readiness >= ${minScore}%`}
          action={<Briefcase className="h-5 w-5 text-indigo-500" />}
        />
        {students.length === 0 ? (
          <EmptyState
            title="No eligible students match this threshold"
            description="Lower the minimum readiness score or CGPA filter to view more candidates."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Roll No</th>
                  <th className="py-3 pr-4">Department</th>
                  <th className="py-3 pr-4">CGPA</th>
                  <th className="py-3">Readiness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {students.map((s) => (
                  <tr key={s.user_id || s.roll_no}>
                    <td className="py-3 pr-4 font-medium">{s.name}</td>
                    <td className="py-3 pr-4 text-slate-500">{s.roll_no}</td>
                    <td className="py-3 pr-4">{s.department}</td>
                    <td className="py-3 pr-4">{s.cgpa}</td>
                    <td className="py-3">
                      <Badge variant="success">{s.placement_score}%</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
