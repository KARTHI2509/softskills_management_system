import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Video } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface MockQuestion {
  question_id: string;
  question_text: string;
}

interface AiFeedback {
  score: number;
  clarityScore?: number;
  structureScore?: number;
  fillerWordCount?: number;
  fillerWordsFound?: string[];
  strengths?: string[];
  suggestions?: string[];
}

interface InterviewHistoryItem {
  interview_id: string;
  score: number | null;
  status: string;
  date: string;
}

export default function MockInterviewPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [selectedQuestion, setSelectedQuestion] = useState('');
  const [responseText, setResponseText] = useState('');
  const [evaluation, setEvaluation] = useState<AiFeedback | null>(null);

  const { data: qData, isLoading: loadingQ } = useQuery({
    queryKey: ['mock-interview', 'questions'],
    queryFn: () =>
      apiGet<{ success: boolean; questions: MockQuestion[] }>('/mock-interview/questions')
  });

  const { data: hData, isLoading: loadingH } = useQuery({
    queryKey: ['mock-interview', 'history'],
    queryFn: () =>
      apiGet<{ success: boolean; history: InterviewHistoryItem[] }>('/mock-interview/history')
  });

  const evalMutation = useMutation({
    mutationFn: () =>
      apiPost<{ success: boolean } & AiFeedback>('/mock-interview/ai-evaluate', {
        question: selectedQuestion || 'Tell me about yourself and your key strengths.',
        responseText
      }),
    onSuccess: (res) => {
      setEvaluation(res);
      qc.invalidateQueries({ queryKey: ['mock-interview', 'history'] });
      toast.success('AI feedback generated!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (loadingQ || loadingH) return <PageSkeleton />;

  const questions = qData?.questions ?? [];
  const history = hData?.history ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">AI Mock Interview</h1>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Practice Interview Answer"
            description="Select a prompt and get AI feedback on clarity, STAR structure, and filler words."
          />
          {questions.length > 0 && (
            <select
              aria-label="Interview question"
              value={selectedQuestion}
              onChange={(e) => setSelectedQuestion(e.target.value)}
              className="mb-4 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Tell me about yourself and your key strengths.</option>
              {questions.map((q, idx) => (
                <option key={q.question_id || `q-${idx}`} value={q.question_text}>
                  {q.question_text}
                </option>
              ))}
            </select>
          )}
          <textarea
            rows={6}
            value={responseText}
            onChange={(e) => setResponseText(e.target.value)}
            placeholder="Type your interview answer using the STAR method..."
            className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <div className="mt-4">
            <Button
              loading={evalMutation.isPending}
              disabled={!responseText.trim()}
              onClick={() => evalMutation.mutate()}
            >
              Analyze with Gemini AI
            </Button>
          </div>

          {evaluation && (
            <div className="mt-6 space-y-4 rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="info">Overall: {evaluation.score}/100</Badge>
                {evaluation.clarityScore !== undefined && (
                  <Badge variant="success">Clarity: {evaluation.clarityScore}/100</Badge>
                )}
                {evaluation.structureScore !== undefined && (
                  <Badge variant="default">Structure: {evaluation.structureScore}/100</Badge>
                )}
                {evaluation.fillerWordCount !== undefined && (
                  <Badge variant={evaluation.fillerWordCount > 2 ? 'warning' : 'success'}>
                    Filler words: {evaluation.fillerWordCount}
                  </Badge>
                )}
              </div>
              {evaluation.strengths && evaluation.strengths.length > 0 && (
                <div>
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400">Strengths</p>
                  <ul className="mt-1 list-disc pl-5 text-slate-700 dark:text-slate-300">
                    {evaluation.strengths.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {evaluation.suggestions && evaluation.suggestions.length > 0 && (
                <div>
                  <p className="font-semibold text-amber-600 dark:text-amber-400">
                    Improvement Tips
                  </p>
                  <ul className="mt-1 list-disc pl-5 text-slate-700 dark:text-slate-300">
                    {evaluation.suggestions.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent Sessions" action={<Video className="h-4 w-4 text-indigo-500" />} />
          {history.length === 0 ? (
            <EmptyState
              title="No sessions yet"
              description="Submit your first mock interview answer to see history."
            />
          ) : (
            <ul className="space-y-2.5 text-sm">
              {history.map((h) => (
                <li
                  key={h.interview_id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <span>{new Date(h.date).toLocaleDateString()}</span>
                  <Badge variant="info">{h.score ?? 0}%</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
