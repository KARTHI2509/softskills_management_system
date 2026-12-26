import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Bot } from 'lucide-react';
import { apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Badge } from '../../../shared/components/Badge';
import { Button } from '../../../shared/components/Button';
import { useToast } from '../../../shared/components/Toast';

export default function CareerAdvisorPage() {
  const toast = useToast();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [source, setSource] = useState<'gemini' | 'fallback' | null>(null);

  const askMutation = useMutation({
    mutationFn: () =>
      apiPost<{
        success: boolean;
        source?: 'gemini' | 'fallback';
        answer?: string;
        advice?: string;
        response?: string;
      }>('/advisor/ask', { prompt: question }),
    onSuccess: (res) => {
      setAnswer(res.answer || res.advice || res.response || 'No response received.');
      setSource(res.source ?? null);
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">AI Career Advisor</h1>
      <Card>
        <CardHeader
          title="Ask Placement & Career Questions"
          description="Get tailored guidance on interview preparation, projects, and target companies."
          action={<Bot className="h-5 w-5 text-indigo-500" />}
        />
        <div className="space-y-4">
          <textarea
            rows={4}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. How should I prepare for backend engineering interviews in 4 weeks?"
            className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <Button
            loading={askMutation.isPending}
            disabled={!question.trim()}
            onClick={() => askMutation.mutate()}
          >
            Ask Advisor
          </Button>
          {answer && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
              {source && (
                <div className="flex justify-end">
                  <Badge variant={source === 'gemini' ? 'success' : 'warning'}>
                    {source === 'gemini' ? 'Powered by Gemini' : 'Offline Fallback'}
                  </Badge>
                </div>
              )}
              <div className="whitespace-pre-wrap">{answer}</div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
