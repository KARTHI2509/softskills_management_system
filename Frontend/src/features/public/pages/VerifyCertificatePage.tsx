import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import { apiGet } from '../../../shared/api/client';
import { Card } from '../../../shared/components/Card';
import { Badge } from '../../../shared/components/Badge';
import { Button } from '../../../shared/components/Button';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { useToast } from '../../../shared/components/Toast';

interface VerifiedCert {
  certificate_id: string;
  type: string;
  verification_hash: string;
  issued_at: string;
  student_name: string;
  department: string;
  roll_no?: string;
  placement_score?: number;
  profile_verified?: boolean;
}

export default function VerifyCertificatePage() {
  const { hash } = useParams<{ hash: string }>();
  const toast = useToast();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['verify-certificate', hash],
    queryFn: () =>
      apiGet<{ success: boolean; verified: boolean; certificate: VerifiedCert }>(
        `/certificates/verify/${encodeURIComponent(hash || '')}`
      ),
    enabled: Boolean(hash),
    retry: false
  });

  if (isLoading) return <PageSkeleton />;

  const cert = data?.certificate;
  const shareUrl = window.location.href;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <Card className="space-y-6 p-8 text-center">
        {isError || !cert ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Certificate Not Found
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No issued SkillForge certificate matches hash{' '}
              <span className="font-mono font-semibold">{hash}</span>.
            </p>
            <div className="pt-2">
              <Link
                to="/"
                className="inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Back to SkillForge
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div className="space-y-1">
              <Badge variant="success">Verified Credential</Badge>
              <h1 className="pt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {cert.type.replace(/_/g, ' ')} Certificate
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Issued by SkillForge Placement Readiness Platform
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left text-sm dark:border-slate-800 dark:bg-slate-950">
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase text-slate-500">Recipient</dt>
                  <dd className="font-semibold">{cert.student_name}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-500">Department</dt>
                  <dd className="font-medium">{cert.department}</dd>
                </div>
                {cert.roll_no && (
                  <div>
                    <dt className="text-xs uppercase text-slate-500">Roll No</dt>
                    <dd className="font-mono">{cert.roll_no}</dd>
                  </div>
                )}
                {typeof cert.placement_score === 'number' && (
                  <div>
                    <dt className="text-xs uppercase text-slate-500">Readiness Score</dt>
                    <dd className="font-semibold">{cert.placement_score}%</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs uppercase text-slate-500">Issued On</dt>
                  <dd>{new Date(cert.issued_at).toLocaleDateString()}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-500">Verification Hash</dt>
                  <dd className="font-mono text-xs">{cert.verification_hash}</dd>
                </div>
              </dl>
              {cert.profile_verified && (
                <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <Award className="h-4 w-4" />
                  Academic profile verified by the Placement Cell
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(shareUrl).then(
                    () => toast.success('Verification link copied!'),
                    () => toast.error('Could not copy link.')
                  );
                }}
              >
                <Copy className="h-4 w-4" />
                Copy Share Link
              </Button>
              <Link
                to="/"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Visit SkillForge
              </Link>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
