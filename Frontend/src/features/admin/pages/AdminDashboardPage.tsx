import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, Users } from 'lucide-react';
import { apiGet, apiPut, getApiErrorMessage } from '../../../shared/api/client';
import type { User, UserRole } from '../../../shared/api/types';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface AdminStats {
  totalUsers: number;
  students: number;
  faculty: number;
  placementOfficers: number;
  admins: number;
  dbStatus?: string;
  ai?: {
    configured: boolean;
    model: string;
  };
  emailConfigured?: boolean;
  turnConfigured?: boolean;
}

const ROLES: UserRole[] = ['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN'];

export default function AdminDashboardPage() {
  const toast = useToast();
  const qc = useQueryClient();

  const { data: statsData, isLoading: loadingStats } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => apiGet<{ success: boolean; stats: AdminStats }>('/admin/stats')
  });

  const { data: usersData, isLoading: loadingUsers } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiGet<{ success: boolean; users: User[] }>('/admin/users')
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      apiPut(`/admin/users/${userId}/role`, { role }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success('User role updated.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update role.'))
  });

  if (loadingStats || loadingUsers) return <PageSkeleton />;

  const stats = statsData?.stats;
  const users = usersData?.users ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Admin Console</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage platform users, role assignments, and system health.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Total Users</span>
          <p className="mt-2 text-3xl font-bold">{stats?.totalUsers ?? users.length}</p>
        </Card>
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Students</span>
          <p className="mt-2 text-3xl font-bold">{stats?.students ?? 0}</p>
        </Card>
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Faculty</span>
          <p className="mt-2 text-3xl font-bold">{stats?.faculty ?? 0}</p>
        </Card>
        <Card>
          <span className="text-xs font-medium uppercase text-slate-500">Admins & TPO</span>
          <p className="mt-2 text-3xl font-bold">
            {(stats?.admins ?? 0) + (stats?.placementOfficers ?? 0)}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="System & Integration Status"
          description="Live configuration checks (no secrets are exposed)."
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
            <span className="font-medium">Database</span>
            <Badge variant="success">{stats?.dbStatus || 'Connected'}</Badge>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
            <div>
              <p className="font-medium">Gemini AI</p>
              <p className="text-[11px] text-slate-500">{stats?.ai?.model || 'gemini-3.5-flash-lite'}</p>
            </div>
            <Badge variant={stats?.ai?.configured ? 'success' : 'warning'}>
              {stats?.ai?.configured ? 'Active' : 'Fallback'}
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
            <span className="font-medium">Email / OTP</span>
            <Badge variant={stats?.emailConfigured ? 'success' : 'warning'}>
              {stats?.emailConfigured ? 'Configured' : 'Missing'}
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
            <span className="font-medium">WebRTC TURN</span>
            <Badge variant={stats?.turnConfigured ? 'success' : 'warning'}>
              {stats?.turnConfigured ? 'Configured' : 'STUN Only'}
            </Badge>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="User Management"
          description="Assign roles across students, faculty, placement officers, and admins."
          action={<Shield className="h-5 w-5 text-indigo-500" />}
        />
        {users.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No users found"
            description="Registered accounts will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Department</th>
                  <th className="py-3 pr-4">Current Role</th>
                  <th className="py-3">Change Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.user_id}>
                    <td className="py-3 pr-4 font-medium">{u.name}</td>
                    <td className="py-3 pr-4 text-slate-500">{u.email}</td>
                    <td className="py-3 pr-4">{u.department}</td>
                    <td className="py-3 pr-4">
                      <Badge variant="info">{u.role}</Badge>
                    </td>
                    <td className="py-3">
                      <select
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        disabled={roleMutation.isPending}
                        onChange={(e) =>
                          roleMutation.mutate({
                            userId: u.user_id,
                            role: e.target.value as UserRole
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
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
