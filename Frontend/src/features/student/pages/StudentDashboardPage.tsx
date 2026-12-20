import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, BookOpen, CalendarCheck, Clock, Play, Square, TrendingUp } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';
import { useAuth } from '../../auth/context/AuthContext';

interface DashboardStats {
  placementScore: number;
  cgpa: number;
  attendanceRate: number;
  totalMockInterviews: number;
  avgAptitudeScore: number;
  weeklyScores: number[];
  trainerFeedback?: {
    feedback: string;
    trainerName: string;
    reviewedDate: string;
    rating: number | string;
  };
}

interface Certificate {
  certificate_id: string;
  type: string;
  verification_hash: string;
  issued_at: string;
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['student', 'dashboard'],
    queryFn: () => apiGet<{ success: boolean; stats: DashboardStats }>('/student/dashboard')
  });

  const { data: activeStudy } = useQuery({
    queryKey: ['student', 'study-active'],
    queryFn: () =>
      apiGet<{ success: boolean; activeSession: { session_id: string; start_time: string } | null }>(
        '/student/study-session/active'
      )
  });

  const { data: certsData } = useQuery({
    queryKey: ['certificates'],
    queryFn: () => apiGet<{ success: boolean; certificates: Certificate[] }>('/certificates')
  });

  const checkInMutation = useMutation({
    mutationFn: () => apiPost('/student/study-session/checkin'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student', 'study-active'] });
      toast.success('Study session started!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const checkOutMutation = useMutation({
    mutationFn: () => apiPost('/student/study-session/checkout'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student', 'study-active'] });
      toast.success('Study session logged!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const claimCertMutation = useMutation({
    mutationFn: () => apiPost('/certificates/claim', { type: 'Placement Readiness' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['certificates'] });
      toast.success('Certificate issued!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Could not claim certificate.'))
  });

  if (isLoading) return <PageSkeleton />;

  const d = stats?.stats;
  const certificates = certsData?.certificates ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Welcome, {user?.name}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track your placement readiness, study sessions, and mentor feedback.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeStudy?.activeSession ? (
            <Button
              variant="danger"
              size="sm"
              loading={checkOutMutation.isPending}
              onClick={() => checkOutMutation.mutate()}
            >
              <Square className="h-3.5 w-3.5" />
              End Study Session
            </Button>
          ) : (
            <Button
              size="sm"
              loading={checkInMutation.isPending}
              onClick={() => checkInMutation.mutate()}
            >
              <Play className="h-3.5 w-3.5" />
              Start Study Session
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium uppercase">Placement Score</span>
            <TrendingUp className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{d?.placementScore ?? 0}%</p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium uppercase">Attendance</span>
            <CalendarCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{d?.attendanceRate ?? 0}%</p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium uppercase">Avg Aptitude</span>
            <BookOpen className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{d?.avgAptitudeScore ?? 0}%</p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium uppercase">Mock Interviews</span>
            <Clock className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{d?.totalMockInterviews ?? 0}</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Latest Trainer Feedback" />
          {d?.trainerFeedback ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {d.trainerFeedback.feedback}
              </p>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{d.trainerFeedback.trainerName}</span>
                <span>{d.trainerFeedback.reviewedDate}</span>
              </div>
            </div>
          ) : (
            <EmptyState
              title="No trainer feedback yet"
              description="Complete a mock interview or faculty task to receive personalized feedback."
              action={
                <Link
                  to="/mock-interview"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Practice Mock Interview
                </Link>
              }
            />
          )}
        </Card>

        <Card>
          <CardHeader
            title="Certificates"
            action={
              <Button
                size="sm"
                variant="outline"
                loading={claimCertMutation.isPending}
                onClick={() => claimCertMutation.mutate()}
              >
                <Award className="h-3.5 w-3.5" />
                Claim Certificate
              </Button>
            }
          />
          {certificates.length === 0 ? (
            <EmptyState
              title="No certificates issued yet"
              description="Reach the readiness milestone and claim your verified placement certificate."
            />
          ) : (
            <ul className="space-y-2.5">
              {certificates.map((c) => (
                <li
                  key={c.certificate_id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <div>
                    <p className="font-medium">{c.type}</p>
                    <p className="text-xs text-slate-500">Hash: {c.verification_hash.slice(0, 14)}…</p>
                  </div>
                  <Badge variant="success">Verified</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
