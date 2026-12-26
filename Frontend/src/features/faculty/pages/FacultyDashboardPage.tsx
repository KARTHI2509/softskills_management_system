import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Users } from 'lucide-react';
import { apiDelete, apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface StudentRow {
  user_id: string;
  name: string;
  email: string;
  department: string;
  roll_no: string;
  cgpa: number;
  placement_score: number;
  pending_tasks?: number | string;
  completed_tasks?: number | string;
}

export default function FacultyDashboardPage() {
  const toast = useToast();
  const qc = useQueryClient();

  const { data: myStudentsData, isLoading: loadingMine } = useQuery({
    queryKey: ['faculty', 'my-students'],
    queryFn: () => apiGet<{ success: boolean; students: StudentRow[] }>('/faculty/my-students')
  });

  const { data: allStudentsData, isLoading: loadingAll } = useQuery({
    queryKey: ['faculty', 'all-students'],
    queryFn: () => apiGet<{ success: boolean; students: StudentRow[] }>('/faculty/students')
  });

  const assignMutation = useMutation({
    mutationFn: (studentId: string) => apiPost('/faculty/assign-student', { studentId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faculty'] });
      toast.success('Student assigned to your batch.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const unassignMutation = useMutation({
    mutationFn: (studentId: string) => apiDelete(`/faculty/unassign-student/${studentId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faculty'] });
      toast.success('Student removed from your batch.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (loadingMine || loadingAll) return <PageSkeleton />;

  const myStudents = myStudentsData?.students ?? [];
  const allStudents = allStudentsData?.students ?? [];
  const myIds = new Set(myStudents.map((s) => s.user_id));
  const avgBatchScore =
    myStudents.length > 0
      ? Math.round(
          myStudents.reduce((acc, s) => acc + Number(s.placement_score || 0), 0) / myStudents.length
        )
      : 0;
  const totalPendingTasks = myStudents.reduce((acc, s) => acc + Number(s.pending_tasks || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Faculty Hub</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mentor assigned students, schedule live interviews, and track batch readiness.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/faculty/tasks"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Manage Tasks
          </Link>
          <Link
            to="/faculty/questions"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Question Bank
          </Link>
          <Link
            to="/live-interview/schedule"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Schedule Interview
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Assigned Students</span>
          <p className="mt-2 text-3xl font-bold">{myStudents.length}</p>
        </Card>
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Total Students</span>
          <p className="mt-2 text-3xl font-bold">{allStudents.length}</p>
        </Card>
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Batch Avg Readiness</span>
          <p className="mt-2 text-3xl font-bold">{avgBatchScore}%</p>
        </Card>
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Pending Tasks</span>
          <p className="mt-2 text-3xl font-bold">{totalPendingTasks}</p>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="My Assigned Batch"
          description={`${myStudents.length} student(s) currently mentored by you.`}
          action={<Users className="h-5 w-5 text-indigo-500" />}
        />
        {myStudents.length === 0 ? (
          <EmptyState
            title="No students assigned yet"
            description="Assign students from the directory below to track their progress."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Roll No</th>
                  <th className="py-3 pr-4">Dept / CGPA</th>
                  <th className="py-3 pr-4">Tasks</th>
                  <th className="py-3 pr-4">Readiness</th>
                  <th className="py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {myStudents.map((s) => (
                  <tr key={s.user_id}>
                    <td className="py-3 pr-4 font-medium">
                      <Link
                        to={`/faculty/student/${s.user_id}`}
                        className="text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {s.name}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-slate-500">{s.roll_no}</td>
                    <td className="py-3 pr-4 text-slate-500">
                      {s.department} · {Number(s.cgpa || 0).toFixed(2)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {s.completed_tasks ?? 0} done / {s.pending_tasks ?? 0} pending
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="info">{s.placement_score}%</Badge>
                    </td>
                    <td className="py-3">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => unassignMutation.mutate(s.user_id)}
                      >
                        Unassign
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="All Students Directory" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {allStudents.map((s) => (
            <div
              key={s.user_id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-sm">{s.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {s.roll_no} · {s.department}
                </p>
              </div>
              {!myIds.has(s.user_id) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => assignMutation.mutate(s.user_id)}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Assign
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
