import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import { Briefcase, CheckCircle2, Download, FileSpreadsheet, Plus, ShieldCheck } from 'lucide-react';
import { apiClient, apiGet, apiPost, apiPut, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

type TabKey = 'overview' | 'drives' | 'verification' | 'nirf';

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

interface DriveRow {
  drive_id: string;
  company_name: string;
  role_title: string;
  ctc_lpa: number | string;
  location: string;
  min_cgpa: number | string;
  max_backlogs: number;
  eligible_departments: string[];
  min_readiness_score: number;
  deadline?: string | null;
  rounds: string[];
  status: 'OPEN' | 'CLOSED' | 'COMPLETED';
  applicant_count: number;
  offer_count: number;
}

interface DriveApplicationRow {
  application_id: string;
  name: string;
  email: string;
  roll_no: string;
  department: string;
  cgpa: number | string;
  placement_score: number;
  ats_score?: number | null;
  profile_verified?: boolean;
  current_round: string;
  status: 'APPLIED' | 'SHORTLISTED' | 'OFFERED' | 'REJECTED' | 'WITHDRAWN';
  offered_ctc?: number | string | null;
  joining_date?: string | null;
}

interface VerificationStudent {
  user_id: string;
  name: string;
  email: string;
  department: string;
  roll_no: string;
  cgpa: number | string;
  tenth_pct?: number | string | null;
  twelfth_pct?: number | string | null;
  active_backlogs: number;
  batch_year: number;
  placement_score: number;
  profile_verified: boolean;
}

interface NirfReport {
  generatedAt: string;
  totalStudents: number;
  verifiedStudents: number;
  placedStudents: number;
  totalOffers: number;
  placementRate: number;
  avgReadiness: number;
  medianCtc: number;
  avgCtc: number;
  highestCtc: number;
  byDepartment: {
    department: string;
    total_students: number;
    placed_students: number;
    avg_readiness: number | string;
  }[];
  byCompany: { company: string; offers: number; maxCtc: number }[];
}

export default function PlacementDashboardPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>('overview');
  const [minScore, setMinScore] = useState(60);
  const [minCgpa, setMinCgpa] = useState(7.0);

  // Create drive form state
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [ctcLpa, setCtcLpa] = useState('8.0');
  const [location, setLocation] = useState('Bengaluru / Hybrid');
  const [driveMinCgpa, setDriveMinCgpa] = useState('7.0');
  const [maxBacklogs, setMaxBacklogs] = useState('0');
  const [deptsInput, setDeptsInput] = useState('CSE,ECE,IT');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [selectedDriveId, setSelectedDriveId] = useState<string | null>(null);
  const [appEdits, setAppEdits] = useState<
    Record<string, { current_round: string; status: string; offered_ctc: string }>
  >({});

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

  const { data: drivesData } = useQuery({
    queryKey: ['placement', 'drives'],
    queryFn: () => apiGet<{ success: boolean; drives: DriveRow[] }>('/placement/drives'),
    enabled: tab === 'drives'
  });

  const { data: appsData, isLoading: loadingApps } = useQuery({
    queryKey: ['placement', 'drive-apps', selectedDriveId],
    queryFn: () =>
      apiGet<{ success: boolean; applications: DriveApplicationRow[] }>(
        `/placement/drives/${selectedDriveId}/applications`
      ),
    enabled: Boolean(selectedDriveId)
  });

  const { data: verifyData } = useQuery({
    queryKey: ['placement', 'students'],
    queryFn: () => apiGet<{ success: boolean; students: VerificationStudent[] }>('/placement/students'),
    enabled: tab === 'verification'
  });

  const { data: nirfData } = useQuery({
    queryKey: ['placement', 'nirf-report'],
    queryFn: () => apiGet<{ success: boolean; report: NirfReport }>('/placement/nirf-report'),
    enabled: tab === 'nirf'
  });

  const createDriveMutation = useMutation({
    mutationFn: () =>
      apiPost('/placement/drives', {
        company_name: companyName,
        role_title: roleTitle,
        ctc_lpa: Number(ctcLpa) || 0,
        location,
        description,
        min_cgpa: Number(driveMinCgpa) || 0,
        max_backlogs: Number(maxBacklogs) || 0,
        eligible_departments: deptsInput
          .split(',')
          .map((d) => d.trim().toUpperCase())
          .filter(Boolean),
        deadline: deadline || null
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['placement'] });
      setCompanyName('');
      setRoleTitle('');
      setDescription('');
      toast.success('Placement drive published!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const driveStatusMutation = useMutation({
    mutationFn: ({ driveId, status }: { driveId: string; status: 'OPEN' | 'CLOSED' | 'COMPLETED' }) =>
      apiPut(`/placement/drives/${driveId}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['placement'] });
      toast.success('Drive status updated.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const updateAppMutation = useMutation({
    mutationFn: ({
      applicationId,
      current_round,
      status,
      offered_ctc
    }: {
      applicationId: string;
      current_round: string;
      status: string;
      offered_ctc: string;
    }) =>
      apiPut(`/placement/applications/${applicationId}`, {
        current_round,
        status,
        offered_ctc: offered_ctc !== '' ? Number(offered_ctc) : null
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['placement'] });
      toast.success('Candidate status updated.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const verifyMutation = useMutation({
    mutationFn: ({ studentId, verified }: { studentId: string; verified: boolean }) =>
      apiPut(`/placement/students/${studentId}/verify`, { verified }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['placement'] });
      toast.success('Verification status updated.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const handleDownloadShortlist = async (driveId: string, name: string) => {
    try {
      const res = await apiClient.get(`/placement/drives/${driveId}/export-csv`, {
        responseType: 'blob'
      });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name.replace(/[^a-z0-9_-]+/gi, '_')}_shortlist.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Shortlist CSV downloaded.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not export shortlist.'));
    }
  };

  const handleExportNirfCsv = (report: NirfReport) => {
    const lines = [
      ['Metric', 'Value'],
      ['Total Students', report.totalStudents],
      ['Verified Students', report.verifiedStudents],
      ['Placed Students', report.placedStudents],
      ['Total Offers', report.totalOffers],
      ['Placement Rate (%)', report.placementRate],
      ['Median CTC (LPA)', report.medianCtc],
      ['Average CTC (LPA)', report.avgCtc],
      ['Highest CTC (LPA)', report.highestCtc],
      [],
      ['Department', 'Total Students', 'Placed Students', 'Avg Readiness (%)'],
      ...report.byDepartment.map((d) => [d.department, d.total_students, d.placed_students, d.avg_readiness])
    ];
    const csv = lines.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'NAAC_NIRF_Placement_Report.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('NAAC/NIRF CSV exported!');
  };

  const handleExportNirfPdf = (report: NirfReport) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('SkillForge — NAAC / NIRF Placement Report', 14, 20);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date(report.generatedAt).toLocaleString()}`, 14, 28);
    doc.setFontSize(12);
    const lines = [
      `Total Students: ${report.totalStudents}`,
      `Verified Profiles: ${report.verifiedStudents}`,
      `Placed Students: ${report.placedStudents} (${report.placementRate}%)`,
      `Total Offers: ${report.totalOffers}`,
      `Median CTC: ${report.medianCtc} LPA`,
      `Average CTC: ${report.avgCtc} LPA`,
      `Highest CTC: ${report.highestCtc} LPA`
    ];
    lines.forEach((l, i) => doc.text(l, 14, 42 + i * 8));
    doc.text('Department Breakdown', 14, 108);
    doc.setFontSize(10);
    report.byDepartment.forEach((d, i) => {
      doc.text(
        `${d.department}: ${d.placed_students}/${d.total_students} placed | Avg Readiness ${d.avg_readiness}%`,
        14,
        118 + i * 7
      );
    });
    doc.save('NAAC_NIRF_Placement_Report.pdf');
    toast.success('NAAC/NIRF PDF exported!');
  };

  if (loadingEligible || loadingDept || loadingAnalytics) return <PageSkeleton />;

  const summary = analyticsData?.summary;
  const students = eligibleData?.students ?? [];
  const departments = deptData?.comparison ?? [];
  const drives = drivesData?.drives ?? [];
  const applications = appsData?.applications ?? [];
  const verifyStudents = verifyData?.students ?? [];
  const nirf = nirfData?.report;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Placement Hub</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage campus drives, verify student profiles, track offers, and export NAAC/NIRF reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
          {(
            [
              ['overview', 'Overview'],
              ['drives', 'Campus Drives'],
              ['verification', 'Verification'],
              ['nirf', 'NAAC / NIRF']
            ] as [TabKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === key
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <>
          <div className="flex flex-wrap items-center justify-end gap-4">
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
        </>
      )}

      {tab === 'drives' && (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Publish Campus Placement Drive" action={<Plus className="h-4 w-4 text-indigo-500" />} />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createDriveMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <Input label="Company Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
                <Input label="Role Title" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} required />
                <Input label="CTC (LPA)" type="number" step="0.1" value={ctcLpa} onChange={(e) => setCtcLpa(e.target.value)} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <Input label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
                <Input label="Min CGPA" type="number" step="0.1" value={driveMinCgpa} onChange={(e) => setDriveMinCgpa(e.target.value)} />
                <Input label="Max Backlogs" type="number" min={0} value={maxBacklogs} onChange={(e) => setMaxBacklogs(e.target.value)} />
                <Input label="Deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Eligible Departments (comma-separated)" value={deptsInput} onChange={(e) => setDeptsInput(e.target.value)} />
                <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <Button type="submit" loading={createDriveMutation.isPending}>
                Publish Drive
              </Button>
            </form>
          </Card>

          <Card>
            <CardHeader title="Published Drives & Applicant Pipeline" />
            {drives.length === 0 ? (
              <EmptyState title="No drives published yet" description="Create a campus drive above." />
            ) : (
              <div className="space-y-4">
                {drives.map((d) => (
                  <div key={d.drive_id} className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold">{d.company_name} — {d.role_title}</p>
                        <p className="text-xs text-slate-500">
                          {d.ctc_lpa} LPA · Min CGPA {Number(d.min_cgpa).toFixed(1)} · Max Backlogs {d.max_backlogs} · {d.applicant_count} applicant(s) · {d.offer_count} offer(s)
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={d.status === 'OPEN' ? 'success' : 'warning'}>{d.status}</Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedDriveId((cur) => (cur === d.drive_id ? null : d.drive_id))}
                        >
                          {selectedDriveId === d.drive_id ? 'Hide Applicants' : 'Manage Applicants'}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDownloadShortlist(d.drive_id, d.company_name)}
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            driveStatusMutation.mutate({
                              driveId: d.drive_id,
                              status: d.status === 'OPEN' ? 'CLOSED' : 'OPEN'
                            })
                          }
                        >
                          {d.status === 'OPEN' ? 'Close' : 'Reopen'}
                        </Button>
                      </div>
                    </div>

                    {selectedDriveId === d.drive_id && (
                      <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                        {loadingApps ? (
                          <p className="text-xs text-slate-500">Loading applicants...</p>
                        ) : applications.length === 0 ? (
                          <p className="text-xs text-slate-500">No students have applied yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {applications.map((a) => {
                              const draft = appEdits[a.application_id] ?? {
                                current_round: a.current_round,
                                status: a.status,
                                offered_ctc: a.offered_ctc != null ? String(a.offered_ctc) : String(d.ctc_lpa)
                              };
                              return (
                                <div
                                  key={a.application_id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950"
                                >
                                  <div>
                                    <p className="font-semibold">{a.name} ({a.roll_no})</p>
                                    <p className="text-slate-500">
                                      {a.department} · CGPA {a.cgpa} · Readiness {a.placement_score}%
                                      {a.ats_score != null ? ` · ATS ${a.ats_score}%` : ''}
                                    </p>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="text"
                                      aria-label="Current round"
                                      value={draft.current_round}
                                      onChange={(e) =>
                                        setAppEdits((p) => ({
                                          ...p,
                                          [a.application_id]: { ...draft, current_round: e.target.value }
                                        }))
                                      }
                                      className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                                    />
                                    <select
                                      aria-label="Application status"
                                      value={draft.status}
                                      onChange={(e) =>
                                        setAppEdits((p) => ({
                                          ...p,
                                          [a.application_id]: { ...draft, status: e.target.value }
                                        }))
                                      }
                                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                                    >
                                      <option value="APPLIED">APPLIED</option>
                                      <option value="SHORTLISTED">SHORTLISTED</option>
                                      <option value="OFFERED">OFFERED</option>
                                      <option value="REJECTED">REJECTED</option>
                                    </select>
                                    {draft.status === 'OFFERED' && (
                                      <input
                                        type="number"
                                        step="0.1"
                                        aria-label="Offered CTC LPA"
                                        placeholder="CTC LPA"
                                        value={draft.offered_ctc}
                                        onChange={(e) =>
                                          setAppEdits((p) => ({
                                            ...p,
                                            [a.application_id]: { ...draft, offered_ctc: e.target.value }
                                          }))
                                        }
                                        className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                                      />
                                    )}
                                    <Button
                                      size="sm"
                                      onClick={() =>
                                        updateAppMutation.mutate({
                                          applicationId: a.application_id,
                                          ...draft
                                        })
                                      }
                                    >
                                      Update
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'verification' && (
        <Card>
          <CardHeader
            title="Student Academic Profile Verification"
            description="Approve academic records (CGPA, 10th/12th %, backlogs) for campus drives."
            action={<ShieldCheck className="h-5 w-5 text-indigo-500" />}
          />
          {verifyStudents.length === 0 ? (
            <EmptyState title="No students registered" description="Students will appear here once registered." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-3 pr-4">Student</th>
                    <th className="py-3 pr-4">Academics</th>
                    <th className="py-3 pr-4">Backlogs</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {verifyStudents.map((s) => (
                    <tr key={s.user_id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.roll_no} · {s.department}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">
                        CGPA {s.cgpa} · 10th: {s.tenth_pct ?? '-'}% · 12th: {s.twelfth_pct ?? '-'}%
                      </td>
                      <td className="py-3 pr-4">{s.active_backlogs ?? 0}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={s.profile_verified ? 'success' : 'warning'}>
                          {s.profile_verified ? 'Verified' : 'Pending'}
                        </Badge>
                      </td>
                      <td className="py-3">
                        <Button
                          size="sm"
                          variant={s.profile_verified ? 'ghost' : 'outline'}
                          onClick={() =>
                            verifyMutation.mutate({ studentId: s.user_id, verified: !s.profile_verified })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {s.profile_verified ? 'Revoke' : 'Verify'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'nirf' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">NAAC / NIRF Placement Summary</h2>
            {nirf && (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => handleExportNirfCsv(nirf)}>
                  <FileSpreadsheet className="h-4 w-4" />
                  Export CSV
                </Button>
                <Button size="sm" onClick={() => handleExportNirfPdf(nirf)}>
                  <Download className="h-4 w-4" />
                  Export PDF
                </Button>
              </div>
            )}
          </div>

          {!nirf ? (
            <PageSkeleton />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <span className="text-xs uppercase text-slate-500">Placement Rate</span>
                  <p className="mt-2 text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                    {nirf.placementRate}%
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {nirf.placedStudents} / {nirf.totalStudents} placed
                  </p>
                </Card>
                <Card>
                  <span className="text-xs uppercase text-slate-500">Median CTC</span>
                  <p className="mt-2 text-3xl font-bold">{nirf.medianCtc} LPA</p>
                </Card>
                <Card>
                  <span className="text-xs uppercase text-slate-500">Average CTC</span>
                  <p className="mt-2 text-3xl font-bold">{nirf.avgCtc} LPA</p>
                </Card>
                <Card>
                  <span className="text-xs uppercase text-slate-500">Highest CTC</span>
                  <p className="mt-2 text-3xl font-bold">{nirf.highestCtc} LPA</p>
                </Card>
              </div>

              <Card>
                <CardHeader title="Department-Wise Outcomes" />
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-3 pr-4">Department</th>
                        <th className="py-3 pr-4">Total</th>
                        <th className="py-3 pr-4">Placed</th>
                        <th className="py-3">Avg Readiness</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {nirf.byDepartment.map((d) => (
                        <tr key={d.department}>
                          <td className="py-3 pr-4 font-medium">{d.department}</td>
                          <td className="py-3 pr-4">{d.total_students}</td>
                          <td className="py-3 pr-4">{d.placed_students}</td>
                          <td className="py-3">{d.avg_readiness}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {nirf.byCompany.length > 0 && (
                <Card>
                  <CardHeader title="Company-Wise Offers" />
                  <div className="grid gap-3 sm:grid-cols-3">
                    {nirf.byCompany.map((c) => (
                      <div
                        key={c.company}
                        className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                      >
                        <p className="font-semibold">{c.company}</p>
                        <p className="text-xs text-slate-500">
                          {c.offers} offer(s) · Max {c.maxCtc} LPA
                        </p>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
