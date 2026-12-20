import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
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

export default function AptitudePage() {
  const toast = useToast();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['aptitude', 'questions'],
    queryFn: () =>
      apiGet<{ success: boolean; questions: Question[] }>('/aptitude/questions', {
        category: 'APTITUDE'
      })
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiPost<{ success: boolean; score: number; totalQuestions: number }>('/aptitude/submit', {
        category: 'APTITUDE',
        answers
      }),
    onSuccess: (res) => {
      setResult({ score: res.score, total: res.totalQuestions });
      toast.success(`Test submitted! Score: ${res.score}/${res.totalQuestions}`);
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const questions = (data?.questions ?? []).filter((q) => Array.isArray(q.options) && q.options.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Aptitude Assessment</h1>
        {result && (
          <Badge variant="success">
            Last Score: {result.score}/{result.total}
          </Badge>
        )}
      </div>

      {questions.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No aptitude questions found"
          description="Ask faculty to import aptitude questions in the Question Bank."
        />
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <Card key={q.question_id}>
              <CardHeader title={`Q${idx + 1}. ${q.question_text}`} />
              <div className="grid gap-2 sm:grid-cols-2">
                {q.options.map((opt) => (
                  <label
                    key={opt}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm transition ${
                      answers[q.question_id] === opt
                        ? 'border-indigo-600 bg-indigo-500/10 font-medium'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={q.question_id}
                      value={opt}
                      checked={answers[q.question_id] === opt}
                      onChange={() => setAnswers((p) => ({ ...p, [q.question_id]: opt }))}
                      className="text-indigo-600"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </Card>
          ))}
          <Button
            loading={submitMutation.isPending}
            disabled={Object.keys(answers).length === 0}
            onClick={() => submitMutation.mutate()}
          >
            Submit Aptitude Test
          </Button>
        </div>
      )}
    </div>
  );
}
