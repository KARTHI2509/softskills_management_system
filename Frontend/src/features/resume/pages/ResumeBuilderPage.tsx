import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import { Download, FileText, Sparkles, Upload } from 'lucide-react';
import { apiClient, apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { useToast } from '../../../shared/components/Toast';
import { useAuth } from '../../auth/context/AuthContext';

interface AtsResult {
  score?: number;
  jdMatchScore?: number;
  source?: 'gemini' | 'fallback';
  extractedSkills?: string[];
  missingKeywords?: string[];
  tips?: string[];
  originalName?: string;
  textPreview?: string;
}

interface ResumeHistoryItem {
  resume_id: string;
  ats_score: number;
  created_at: string;
  ai_suggestions?: { originalName?: string } | string | null;
}

export default function ResumeBuilderPage() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'upload' | 'build'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fullName, setFullName] = useState(user?.name || '');
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [summary, setSummary] = useState('');
  const [skills, setSkills] = useState('TypeScript, React, Node.js, PostgreSQL');
  const [experience, setExperience] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [atsResult, setAtsResult] = useState<AtsResult | null>(null);

  const { data: historyData } = useQuery({
    queryKey: ['resume', 'history'],
    queryFn: () =>
      apiGet<{ success: boolean; history?: ResumeHistoryItem[]; resumes?: ResumeHistoryItem[] }>(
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
        score: res.atsScore ?? res.score ?? 0,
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

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('Please choose a PDF, DOCX, DOC, or TXT resume file.');
      const formData = new FormData();
      formData.append('resume', selectedFile);
      if (targetRole.trim()) formData.append('targetRole', targetRole.trim());
      if (jobDescription.trim()) formData.append('jobDescription', jobDescription.trim());
      const res = await apiClient.post<{
        success: boolean;
        atsScore?: number;
        score?: number;
        jdMatchScore?: number;
        source?: 'gemini' | 'fallback';
        extractedSkills?: string[];
        missingKeywords?: string[];
        suggestions?: string[];
        originalName?: string;
        textPreview?: string;
      }>('/resume/upload', formData);
      return res.data;
    },
    onSuccess: (res) => {
      setAtsResult({
        score: res.atsScore ?? res.score ?? 0,
        jdMatchScore: res.jdMatchScore,
        source: res.source,
        extractedSkills: res.extractedSkills,
        missingKeywords: res.missingKeywords,
        tips: res.suggestions,
        originalName: res.originalName || selectedFile?.name,
        textPreview: res.textPreview
      });
      qc.invalidateQueries({ queryKey: ['resume', 'history'] });
      qc.invalidateQueries({ queryKey: ['student', 'dashboard'] });
      toast.success('Uploaded resume analyzed successfully!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const handleFileChange = (file?: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File is larger than 5 MB. Please upload a smaller resume.');
      return;
    }
    setSelectedFile(file);
  };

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

  const pastScans = historyData?.history ?? historyData?.resumes ?? [];

  const getScanName = (item: ResumeHistoryItem) => {
    if (!item.ai_suggestions) return 'Resume scan';
    if (typeof item.ai_suggestions === 'string') {
      try {
        const parsed = JSON.parse(item.ai_suggestions) as { originalName?: string };
        return parsed.originalName || 'Resume scan';
      } catch {
        return 'Resume scan';
      }
    }
    return item.ai_suggestions.originalName || 'Resume scan';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Resume &amp; ATS Checker</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Upload your existing resume (PDF, DOCX, TXT) or build a new one to check ATS &amp; JD match.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                mode === 'upload'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Upload Resume
            </button>
            <button
              type="button"
              onClick={() => setMode('build')}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                mode === 'build'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Build Resume
            </button>
          </div>
          {mode === 'build' && (
            <Button onClick={handleExportPdf}>
              <Download className="h-4 w-4" />
              Export PDF
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-2">
          {mode === 'upload' ? (
            <>
              <CardHeader
                title="Upload Existing Resume for ATS Score"
                description="Supports text-based PDF, DOCX, DOC, and TXT files up to 5 MB."
                action={<Upload className="h-5 w-5 text-indigo-500" />}
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileChange(e.dataTransfer.files?.[0]);
                }}
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 px-6 py-10 text-center transition hover:border-indigo-500 hover:bg-indigo-50 dark:border-indigo-500/40 dark:bg-indigo-500/5"
              >
                <Upload className="mb-2 h-8 w-8 text-indigo-500" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {selectedFile ? selectedFile.name : 'Click to choose or drag & drop your resume'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {selectedFile
                    ? `${(selectedFile.size / 1024).toFixed(1)} KB — ready to scan`
                    : 'PDF, DOCX, DOC, or TXT (max 5 MB)'}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.doc,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/plain"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                  className="hidden"
                />
              </div>

              <Input
                label="Target Role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Software Engineer"
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Target Job Description (Optional — for JD Match %)
                </label>
                <textarea
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the job description here to check keyword match and missing skills..."
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  loading={uploadMutation.isPending}
                  disabled={!selectedFile}
                  onClick={() => uploadMutation.mutate()}
                >
                  <Upload className="h-4 w-4" />
                  Upload &amp; Check ATS Score
                </Button>
                {selectedFile && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                  >
                    Remove File
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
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
                  Experience &amp; Projects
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
            </>
          )}
        </Card>

        <Card className="space-y-4">
          <CardHeader title="ATS Evaluation" />
          {atsResult ? (
            <div className="space-y-3 text-sm">
              {atsResult.originalName && (
                <p className="text-xs font-medium text-slate-500">File: {atsResult.originalName}</p>
              )}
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
              {atsResult.textPreview && (
                <div className="rounded-lg bg-slate-100 p-2.5 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                  <p className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Extracted Text Preview</p>
                  <p className="line-clamp-4">{atsResult.textPreview}</p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Upload your existing resume or switch to &ldquo;Build Resume&rdquo; to evaluate ATS &amp; JD keyword alignment.
            </p>
          )}

          {pastScans.length > 0 && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Past Scans</p>
              <ul className="space-y-2 text-xs">
                {pastScans.slice(0, 8).map((r) => (
                  <li key={r.resume_id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {getScanName(r)} &middot; {new Date(r.created_at).toLocaleDateString()}
                    </span>
                    <span className="shrink-0 font-semibold">{r.ats_score}%</span>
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
