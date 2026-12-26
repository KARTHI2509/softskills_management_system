import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface Question {
  question_id: string;
  question_text: string;
  options: string[];
}

interface ReviewItem {
  question_id: string;
  question_text: string;
  selected: string | null;
  correct_answer: string;
  isCorrect: boolean;
}

interface SubmitResult {
  score: number;
  totalQuestions: number;
  percentage: number;
  newPlacementScore?: number;
  review?: ReviewItem[];
}

interface AptitudeStatsResponse {
  success: boolean;
  stats: {
    testsCompleted: number;
    avgScore: number;
    bestScore: number;
    history?: {
      date: string;
      category: string;
      score: number;
      rawScore: number;
      totalQuestions: number;
    }[];
  };
}

export default function AptitudePage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubmitResult | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['aptitude', 'questions'],
    queryFn: () =>
      apiGet<{ success: boolean; isFallback?: boolean; questions: Question[] }>('/aptitude/questions', {
        category: 'APTITUDE'
      })
  });

  const { data: statsData } = useQuery({
    queryKey: ['aptitude', 'stats'],
    queryFn: () => apiGet<AptitudeStatsResponse>('/aptitude/stats')
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiPost<{ success: boolean } & SubmitResult>('/aptitude/submit', {
        category: 'APTITUDE',
        answers
      }),
    onSuccess: (res) => {
      setResult({
        score: res.score,
        totalQuestions: res.totalQuestions,
        percentage: res.percentage ?? Math.round((res.score / Math.max(1, res.totalQuestions)) * 100),
        newPlacementScore: res.newPlacementScore,
        review: res.review
      });
      qc.invalidateQueries({ queryKey: ['aptitude', 'stats'] });
      qc.invalidateQueries({ queryKey: ['aptitude', 'leaderboard'] });
      qc.invalidateQueries({ queryKey: ['student', 'dashboard'] });
      toast.success(`Test submitted! Score: ${res.score}/${res.totalQuestions}`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const questions = (data?.questions ?? []).filter((q) => Array.isArray(q.options) && q.options.length > 0);
  const stats = statsData?.stats;
  const reviewMap = new Map((result?.review ?? []).map((r) => [r.question_id, r]));
  const answeredCount = Object.keys(answers).length;

  const handleRetake = () => {
    setAnswers({});
    setResult(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Aptitude Assessment</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Questions are graded on the server and update your Placement Readiness Score automatically.
          </p>
        </div>
        {result ? (
          <div className="flex items-center gap-2">
            <Badge variant={result.percentage >= 60 ? 'success' : 'warning'}>
              Score: {result.score}/{result.totalQuestions} ({result.percentage}%)
            </Badge>
            <Button size="sm" variant="outline" onClick={handleRetake}>
              <RotateCcw className="h-3.5 w-3.5" /> Retake
            </Button>
          </div>
        ) : (
          questions.length > 0 && (
            <Badge variant="info">
              Answered: {answeredCount}/{questions.length}
            </Badge>
          )
        )}
      </div>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Tests Completed</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{stats.testsCompleted}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Average Score</p>
            <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400">{stats.avgScore}%</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Best Score</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">{stats.bestScore}%</p>
          </Card>
        </div>
      )}

      {questions.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No aptitude questions found"
          description="Ask faculty to import aptitude questions in the Question Bank."
        />
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => {
            const rev = reviewMap.get(q.question_id);
            return (
              <Card key={q.question_id}>
                <CardHeader
                  title={`Q${idx + 1}. ${q.question_text}`}
                  action={
                    rev ? (
                      <Badge variant={rev.isCorrect ? 'success' : 'danger'}>
                        {rev.isCorrect ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <XCircle className="h-3.5 w-3.5" /> Wrong
                          </span>
                        )}
                      </Badge>
                    ) : null
                  }
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const isSelected = answers[q.question_id] === opt;
                    const isRightOpt =
                      rev && opt.trim().toLowerCase() === rev.correct_answer.trim().toLowerCase();
                    const isWrongSelected = rev && isSelected && !rev.isCorrect;

                    let styleClass =
                      'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50';
                    if (isRightOpt) {
                      styleClass = 'border-emerald-500 bg-emerald-500/10 font-medium';
                    } else if (isWrongSelected) {
                      styleClass = 'border-rose-500 bg-rose-500/10 font-medium';
                    } else if (isSelected) {
                      styleClass = 'border-indigo-600 bg-indigo-500/10 font-medium';
                    }

                    return (
                      <label
                        key={opt}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm transition ${styleClass}`}
                      >
                        <input
                          type="radio"
                          name={q.question_id}
                          value={opt}
                          checked={isSelected}
                          disabled={Boolean(result)}
                          onChange={() => setAnswers((p) => ({ ...p, [q.question_id]: opt }))}
                          className="text-indigo-600"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
                {rev && !rev.isCorrect && (
                  <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Correct Answer: {rev.correct_answer}
                  </p>
                )}
              </Card>
            );
          })}

          {!result && (
            <Button
              loading={submitMutation.isPending}
              disabled={answeredCount === 0}
              onClick={() => submitMutation.mutate()}
            >
              Submit Aptitude Test
            </Button>
          )}
        </div>
      )}

      {stats?.history && stats.history.length > 0 && (
        <Card>
          <CardHeader title="Recent Attempts" />
          <div className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
            {stats.history.slice(0, 6).map((h, i) => (
              <div key={`${h.date}-${i}`} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-medium">{h.category}</span>
                  <span className="ml-2 text-xs text-slate-500">{h.date}</span>
                </div>
                <Badge variant={h.score >= 60 ? 'success' : 'warning'}>
                  {h.rawScore}/{h.totalQuestions} ({h.score}%)
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
