import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import { Download, FileText, Sparkles } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { useToast } from '../../../shared/components/Toast';
import { useAuth } from '../../auth/context/AuthContext';

export default function ResumeBuilderPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState(user?.name || '');
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [summary, setSummary] = useState('');
  const [skills, setSkills] = useState('TypeScript, React, Node.js, PostgreSQL');
  const [experience, setExperience] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [atsResult, setAtsResult] = useState<{
    score?: number;
    jdMatchScore?: number;
    source?: 'gemini' | 'fallback';
    extractedSkills?: string[];
    missingKeywords?: string[];
    tips?: string[];
  } | null>(null);

  const { data: historyData } = useQuery({
    queryKey: ['resume', 'history'],
    queryFn: () =>
      apiGet<{ success: boolean; resumes: { resume_id: string; ats_score: number; created_at: string }[] }>(
        '/resume/history'
      )
  });

  const rewriteMutation = useMutation({
    mutationFn: () =>
      apiPost<{ success: boolean; rewrittenText?: string; rewritten?: string }>('/resume/ai-rewrite', {
        resumeText: summary || experience || `Skills: ${skills}`,
        targetRole
      }),
    onSuccess: (res) => {
      const next = res.rewrittenText || res.rewritten;
      if (next) setSummary(next);
      toast.success('Summary enhanced with AI!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const evalMutation = useMutation({
    mutationFn: () =>
      apiPost<{
        success: boolean;
        atsScore?: number;
        score?: number;
        jdMatchScore?: number;
        source?: 'gemini' | 'fallback';
        extractedSkills?: string[];
        missingKeywords?: string[];
        suggestions?: string[];
      }>('/resume/evaluate-json', {
        targetRole,
        jobDescription,
        resumeData: { fullName, summary, skills: skills.split(',').map((s) => s.trim()), experience }
      }),
    onSuccess: (res) => {
      setAtsResult({
        score: res.atsScore ?? res.score ?? 75,
        jdMatchScore: res.jdMatchScore,
        source: res.source,
        extractedSkills: res.extractedSkills,
        missingKeywords: res.missingKeywords,
        tips: res.suggestions
      });
      toast.success('ATS evaluation complete!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(fullName || 'Resume', 14, 20);
    doc.setFontSize(11);
    doc.text(`${user?.email || ''} | ${targetRole}`, 14, 28);
    doc.setFontSize(13);
    doc.text('Professional Summary', 14, 42);
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(summary || 'Motivated engineering graduate.', 180), 14, 49);
    doc.setFontSize(13);
    doc.text('Technical Skills', 14, 80);
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(skills, 180), 14, 87);
    doc.setFontSize(13);
    doc.text('Experience & Projects', 14, 110);
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(experience || 'Academic & capstone projects.', 180), 14, 117);
    doc.save(`${(fullName || 'resume').replace(/\s+/g, '_')}.pdf`);
    toast.success('Resume exported to PDF!');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Resume Builder</h1>
        <Button onClick={handleExportPdf}>
          <Download className="h-4 w-4" />
          Export PDF
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-2">
          <CardHeader title="Resume Details" action={<FileText className="h-5 w-5 text-indigo-500" />} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Target Role" value={targetRole} onChange={(e) => setTargetRole(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Professional Summary
            </label>
            <textarea
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Write a concise summary of your skills and projects..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <Input label="Skills (comma-separated)" value={skills} onChange={(e) => setSkills(e.target.value)} />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Experience & Projects
            </label>
            <textarea
              rows={4}
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder="Highlight internships, impact metrics, and technologies..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Target Job Description (Optional — for JD Match %)
            </label>
            <textarea
              rows={3}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description here to check keyword match and missing skills..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" loading={rewriteMutation.isPending} onClick={() => rewriteMutation.mutate()}>
              <Sparkles className="h-4 w-4" />
              AI Rewrite Summary
            </Button>
            <Button loading={evalMutation.isPending} onClick={() => evalMutation.mutate()}>
              Check ATS Score
            </Button>
          </div>
        </Card>

        <Card className="space-y-4">
          <CardHeader title="ATS Evaluation" />
          {atsResult ? (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="success">ATS Score: {atsResult.score}/100</Badge>
                {typeof atsResult.jdMatchScore === 'number' && (
                  <Badge variant="info">JD Match: {atsResult.jdMatchScore}%</Badge>
                )}
                {atsResult.source && (
                  <Badge variant={atsResult.source === 'gemini' ? 'success' : 'warning'}>
                    {atsResult.source === 'gemini' ? 'Gemini AI' : 'Offline Fallback'}
                  </Badge>
                )}
              </div>
              {atsResult.extractedSkills && atsResult.extractedSkills.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                    Matched Skills
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {atsResult.extractedSkills.map((k) => (
                      <Badge key={k} variant="success">{k}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {atsResult.missingKeywords && atsResult.missingKeywords.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-amber-600 dark:text-amber-400">
                    Missing Keywords
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {atsResult.missingKeywords.map((k) => (
                      <Badge key={k} variant="warning">{k}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {atsResult.tips && atsResult.tips.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
                  {atsResult.tips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Run &ldquo;Check ATS Score&rdquo; to evaluate keyword alignment for your target role or pasted JD.
            </p>
          )}

          {(historyData?.resumes?.length ?? 0) > 0 && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Past Scans</p>
              <ul className="space-y-2 text-xs">
                {historyData!.resumes.map((r) => (
                  <li key={r.resume_id} className="flex justify-between">
                    <span>{new Date(r.created_at).toLocaleDateString()}</span>
                    <span className="font-semibold">{r.ats_score}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
