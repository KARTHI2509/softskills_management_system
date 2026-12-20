import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Mic } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface Exercise {
  question_id?: string;
  id?: string;
  question_text?: string;
  prompt?: string;
  title?: string;
}

export default function CommunicationPage() {
  const toast = useToast();
  const [selectedPrompt, setSelectedPrompt] = useState('');
  const [responseText, setResponseText] = useState('');
  const [result, setResult] = useState<{ score?: number; feedback?: string } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['communication', 'exercises'],
    queryFn: () => apiGet<{ success: boolean; exercises: Exercise[] }>('/communication/exercises')
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiPost<{ success: boolean; score?: number; feedback?: string; evaluation?: { score?: number; feedback?: string } }>(
        '/communication/submit',
        { prompt: selectedPrompt, responseText }
      ),
    onSuccess: (res) => {
      setResult(res.evaluation || res);
      toast.success('Communication response evaluated!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const exercises = data?.exercises ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Communication Practice</h1>
      {exercises.length === 0 ? (
        <EmptyState
          icon={<Mic className="h-6 w-6" />}
          title="No communication exercises available"
          description="Practice prompts will appear once added to the question bank."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardHeader title="Prompts" />
            <div className="space-y-2">
              {exercises.map((ex, idx) => {
                const text = ex.question_text || ex.prompt || ex.title || `Exercise ${idx + 1}`;
                return (
                  <button
                    key={ex.question_id || ex.id || idx}
                    type="button"
                    onClick={() => {
                      setSelectedPrompt(text);
                      setResult(null);
                    }}
                    className={`w-full rounded-xl border p-3 text-left text-sm transition ${
                      selectedPrompt === text
                        ? 'border-indigo-600 bg-indigo-500/10 font-medium'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    {text}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader
              title="Your Response"
              description={selectedPrompt || 'Select a prompt on the left to begin practicing.'}
            />
            <textarea
              rows={6}
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              placeholder="Write or dictate your structured response..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-4 flex items-center gap-3">
              <Button
                loading={submitMutation.isPending}
                disabled={!responseText.trim()}
                onClick={() => submitMutation.mutate()}
              >
                Evaluate Delivery
              </Button>
            </div>
            {result && (
              <div className="mt-5 rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-4 text-sm">
                {result.score !== undefined && (
                  <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                    Score: {result.score}/100
                  </p>
                )}
                <p className="mt-1 text-slate-700 dark:text-slate-200">
                  {result.feedback || 'Response recorded and scored.'}
                </p>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
