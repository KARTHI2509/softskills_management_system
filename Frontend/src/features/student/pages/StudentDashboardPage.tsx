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
  attendance?: number;
  attendanceRate?: number;
  totalMockInterviews: number;
  aptitudeScore?: number;
  avgAptitudeScore?: number;
  weeklyScores: number[];
  categoryAnalysis?: {
    Aptitude: number;
    Communication: number;
    GD: number;
    MockInterview: number;
  };
  upcomingActivities?: {
    title: string;
    description: string;
    category: string;
    due_date: string;
  }[];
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
  const attendanceVal = d?.attendanceRate ?? d?.attendance ?? 0;
  const aptitudeVal = d?.avgAptitudeScore ?? d?.aptitudeScore ?? 0;
  const categories = d?.categoryAnalysis
    ? [
        { label: 'Aptitude', value: d.categoryAnalysis.Aptitude || 0 },
        { label: 'Communication', value: d.categoryAnalysis.Communication || 0 },
        { label: 'Group Discussion', value: d.categoryAnalysis.GD || 0 },
        { label: 'Mock Interview', value: d.categoryAnalysis.MockInterview || 0 }
      ]
    : [];
  const weekly = d?.weeklyScores ?? [];
  const upcoming = d?.upcomingActivities ?? [];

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
          {typeof d?.cgpa === 'number' && d.cgpa > 0 && (
            <Badge variant="info">CGPA {d.cgpa.toFixed(2)}</Badge>
          )}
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
          <p className="mt-2 text-3xl font-bold">{attendanceVal}%</p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium uppercase">Avg Aptitude</span>
            <BookOpen className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold">{aptitudeVal}%</p>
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
          <CardHeader title="Skill Category Breakdown" />
          <div className="space-y-3">
            {categories.length === 0 ? (
              <p className="text-sm text-slate-500">Complete practice modules to see your breakdown.</p>
            ) : (
              categories.map((cat) => (
                <div key={cat.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{cat.label}</span>
                    <span className="text-slate-500">{cat.value}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, cat.value))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Recent Aptitude Trend" />
          {weekly.length === 0 || weekly.every((v) => v === 0) ? (
            <EmptyState
              title="No aptitude scores yet"
              description="Take an aptitude test to track your progress trend."
              action={
                <Link
                  to="/aptitude"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Start Aptitude Test
                </Link>
              }
            />
          ) : (
            <div className="flex h-36 items-end gap-3 pt-4">
              {weekly.map((score, idx) => (
                <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[11px] font-medium text-slate-500">{score}%</span>
                  <div className="flex h-24 w-full items-end rounded-lg bg-slate-100 dark:bg-slate-800">
                    <div
                      className="w-full rounded-lg bg-indigo-500 transition-all"
                      style={{ height: `${Math.min(100, Math.max(4, score))}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400">#{idx + 1}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Quick Practice Modules" />
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-7">
          {[
            { to: '/student/drives', label: 'Campus Drives' },
            { to: '/student/tasks', label: 'My Tasks' },
            { to: '/mock-interview', label: 'Mock Interview' },
            { to: '/aptitude', label: 'Aptitude' },
            { to: '/coding', label: 'Coding Arena' },
            { to: '/resume-builder', label: 'Resume ATS' },
            { to: '/advisor', label: 'AI Advisor' }
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-center text-xs font-medium hover:border-indigo-500 hover:bg-indigo-50 dark:border-slate-800 dark:hover:bg-indigo-950/30"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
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
            />
          )}
        </Card>

        <Card>
          <CardHeader title="Upcoming Activities" />
          {upcoming.length === 0 ? (
            <EmptyState
              title="No upcoming deadlines"
              description="You're all caught up on scheduled activities."
            />
          ) : (
            <ul className="space-y-2.5">
              {upcoming.map((a, idx) => (
                <li
                  key={`${a.title}-${idx}`}
                  className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-medium">{a.title}</p>
                    <Badge variant="info">{a.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Due: {new Date(a.due_date).toLocaleDateString()}
                  </p>
                </li>
              ))}
            </ul>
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
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.type.replace(/_/g, ' ')}</p>
                    <p className="text-xs text-slate-500">Hash: {c.verification_hash.slice(0, 14)}…</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/verify/${c.verification_hash}`}
                      className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Verify
                    </Link>
                    <Badge variant="success">Verified</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
