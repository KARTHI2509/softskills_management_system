import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Video } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';
import { useAuth } from '../../auth/context/AuthContext';

interface LiveSession {
  session_id: string;
  title: string;
  category: string;
  scheduled_at: string;
  status: string;
  faculty_name?: string;
  student_name?: string;
  overall_score?: number;
}

export default function LiveInterviewSchedulePage() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();

  const canSchedule = user?.role === 'FACULTY' || user?.role === 'ADMIN';
  const [studentId, setStudentId] = useState('');
  const [title, setTitle] = useState('Technical & HR Mock Interview');
  const [category, setCategory] = useState('Technical + HR');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    return d.toISOString().slice(0, 16);
  });

  const { data: sessionsData, isLoading } = useQuery({
    queryKey: ['live-interview', 'sessions'],
    queryFn: () =>
      apiGet<{ success: boolean; sessions: LiveSession[] }>('/live-interview/sessions')
  });

  const { data: studentsData } = useQuery({
    queryKey: ['faculty', 'all-students'],
    queryFn: () =>
      apiGet<{ success: boolean; students: { user_id: string; name: string; roll_no: string }[] }>(
        '/faculty/students'
      ),
    enabled: canSchedule
  });

  const scheduleMutation = useMutation({
    mutationFn: () =>
      apiPost('/live-interview/schedule', {
        studentId,
        title,
        category,
        scheduledAt: new Date(scheduledAt).toISOString()
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['live-interview', 'sessions'] });
      toast.success('Live interview scheduled!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const sessions = sessionsData?.sessions ?? [];
  const students = studentsData?.students ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Live 1-on-1 Interviews</h1>

      {canSchedule && (
        <Card>
          <CardHeader title="Schedule New Session" action={<Calendar className="h-5 w-5 text-indigo-500" />} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              scheduleMutation.mutate();
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Student
              </label>
              <select
                aria-label="Select student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Select a student...</option>
                {students.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.name} ({s.roll_no})
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Date & Time"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              required
            />
            <Input label="Session Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <Input label="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
            <div className="sm:col-span-2">
              <Button type="submit" loading={scheduleMutation.isPending} disabled={!studentId}>
                Schedule Live Interview
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader title="Upcoming & Past Sessions" />
        {sessions.length === 0 ? (
          <EmptyState
            icon={<Video className="h-6 w-6" />}
            title="No live interviews scheduled"
            description="Scheduled 1-on-1 WebRTC interviews will appear here."
          />
        ) : (
          <div className="space-y-3">
            {sessions.map((s) => (
              <div
                key={s.session_id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold">{s.title}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(s.scheduled_at).toLocaleString()} · {s.category}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status}</Badge>
                  {s.status !== 'CANCELLED' && (
                    <Link
                      to={`/live-interview/room/${s.session_id}`}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Join Room
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
