import React from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';

export default function FacultyStudentProfilePage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ['faculty', 'student-profile', id],
    queryFn: () =>
      apiGet<{
        success: boolean;
        student: {
          name: string;
          email: string;
          department: string;
          roll_no: string;
          cgpa: number;
          placement_score: number;
        };
      }>(`/faculty/student/${id}/profile`),
    enabled: Boolean(id)
  });

  if (isLoading) return <PageSkeleton />;
  if (!data?.student) {
    return (
      <EmptyState
        title="Student not found"
        description="The requested student profile could not be loaded."
      />
    );
  }

  const s = data.student;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader
          title={s.name}
          description={`${s.roll_no} · ${s.department} · ${s.email}`}
          action={<Badge variant="info">Readiness {s.placement_score}%</Badge>}
        />
        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <span className="text-slate-500">CGPA:</span> <strong>{s.cgpa}</strong>
          </div>
          <div>
            <span className="text-slate-500">Placement Score:</span>{' '}
            <strong>{s.placement_score}%</strong>
          </div>
        </div>
      </Card>
    </div>
  );
}
