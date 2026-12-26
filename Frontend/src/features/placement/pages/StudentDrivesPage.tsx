import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Calendar, CheckCircle2, MapPin, XCircle } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface DriveItem {
  drive_id: string;
  company_name: string;
  role_title: string;
  ctc_lpa: number | string;
  fixed_ctc?: number | string | null;
  location: string;
  description: string;
  min_cgpa: number | string;
  max_backlogs: number;
  eligible_departments: string[];
  batch_year?: number | null;
  min_readiness_score: number;
  deadline?: string | null;
  rounds: string[];
  status: string;
  eligible?: boolean;
  reasons?: string[];
  applied?: boolean;
  application?: {
    application_id: string;
    current_round: string;
    status: string;
    offered_ctc?: number | string | null;
  } | null;
}

interface ApplicationItem {
  application_id: string;
  company_name: string;
  role_title: string;
  ctc_lpa: number | string;
  current_round: string;
  status: string;
  offered_ctc?: number | string | null;
  joining_date?: string | null;
  updated_at: string;
}

const statusVariant = (status: string): 'success' | 'warning' | 'danger' | 'info' => {
  if (status === 'OFFERED') return 'success';
  if (status === 'SHORTLISTED') return 'info';
  if (status === 'REJECTED' || status === 'WITHDRAWN') return 'danger';
  return 'warning';
};

export default function StudentDrivesPage() {
  const toast = useToast();
  const qc = useQueryClient();

  const { data: drivesData, isLoading: loadingDrives } = useQuery({
    queryKey: ['placement', 'drives'],
    queryFn: () => apiGet<{ success: boolean; drives: DriveItem[] }>('/placement/drives')
  });

  const { data: appsData, isLoading: loadingApps } = useQuery({
    queryKey: ['placement', 'my-applications'],
    queryFn: () => apiGet<{ success: boolean; applications: ApplicationItem[] }>('/placement/my-applications')
  });

  const applyMutation = useMutation({
    mutationFn: (driveId: string) =>
      apiPost<{ success: boolean; message?: string }>(`/placement/drives/${driveId}/apply`),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['placement'] });
      toast.success(res.message || 'Application submitted!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Could not apply to drive.'))
  });

  if (loadingDrives || loadingApps) return <PageSkeleton />;

  const drives = drivesData?.drives ?? [];
  const applications = appsData?.applications ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Campus Placement Drives</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Check your auto-verified eligibility, apply with one click, and track every interview round.
        </p>
      </div>

      <Card>
        <CardHeader
          title="My Applications Pipeline"
          description={`${applications.length} active or past application(s).`}
        />
        {applications.length === 0 ? (
          <EmptyState
            title="No applications yet"
            description="Apply to an eligible placement drive below to track your progress."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-3 pr-4">Company & Role</th>
                  <th className="py-3 pr-4">CTC</th>
                  <th className="py-3 pr-4">Current Round</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {applications.map((a) => (
                  <tr key={a.application_id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{a.company_name}</p>
                      <p className="text-xs text-slate-500">{a.role_title}</p>
                    </td>
                    <td className="py-3 pr-4">{a.offered_ctc ?? a.ctc_lpa} LPA</td>
                    <td className="py-3 pr-4">{a.current_round}</td>
                    <td className="py-3 pr-4">
                      <Badge variant={statusVariant(a.status)}>{a.status}</Badge>
                    </td>
                    <td className="py-3 text-xs text-slate-500">
                      {new Date(a.updated_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {drives.length === 0 ? (
          <Card className="lg:col-span-2">
            <EmptyState
              icon={<Briefcase className="h-6 w-6" />}
              title="No campus drives published yet"
              description="Check back soon — new drives published by the Placement Cell will appear here."
            />
          </Card>
        ) : (
          drives.map((d) => (
            <Card key={d.drive_id} className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {d.company_name}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{d.role_title}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="info">{d.ctc_lpa} LPA</Badge>
                    {d.applied ? (
                      <Badge variant={statusVariant(d.application?.status || 'APPLIED')}>
                        {d.application?.status || 'APPLIED'}
                      </Badge>
                    ) : d.eligible ? (
                      <Badge variant="success">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Eligible
                      </Badge>
                    ) : (
                      <Badge variant="danger">
                        <XCircle className="mr-1 h-3 w-3" />
                        Not Eligible
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {d.location || 'Pan India'}
                  </span>
                  {d.deadline && (
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Deadline: {new Date(d.deadline).toLocaleDateString()}
                    </span>
                  )}
                  <span>Min CGPA: {Number(d.min_cgpa).toFixed(1)}</span>
                  <span>Max Backlogs: {d.max_backlogs}</span>
                  {d.min_readiness_score > 0 && <span>Readiness ≥ {d.min_readiness_score}%</span>}
                </div>

                {d.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-400">{d.description}</p>
                )}

                {Array.isArray(d.rounds) && d.rounds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {d.rounds.map((r) => (
                      <span
                        key={r}
                        className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                )}

                {!d.applied && !d.eligible && d.reasons && d.reasons.length > 0 && (
                  <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                    {d.reasons.join(' · ')}
                  </p>
                )}
              </div>

              <div className="pt-2">
                {d.applied ? (
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    Applied · Current round: {d.application?.current_round}
                  </p>
                ) : (
                  <Button
                    disabled={!d.eligible}
                    loading={applyMutation.isPending}
                    onClick={() => applyMutation.mutate(d.drive_id)}
                    className="w-full sm:w-auto"
                  >
                    One-Click Apply
                  </Button>
                )}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
