import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { useToast } from '../../../shared/components/Toast';

export function EvaluationPanel({
  sessionId,
  onSubmitted
}: {
  sessionId: string;
  onSubmitted?: () => void;
}) {
  const toast = useToast();
  const [communicationScore, setCommunicationScore] = useState('80');
  const [technicalScore, setTechnicalScore] = useState('80');
  const [confidenceScore, setConfidenceScore] = useState('80');
  const [feedback, setFeedback] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiPost(`/live-interview/evaluate/${sessionId}`, {
        communicationScore: Number(communicationScore),
        technicalScore: Number(technicalScore),
        confidenceScore: Number(confidenceScore),
        feedback
      }),
    onSuccess: () => {
      toast.success('Interview evaluation saved!');
      onSubmitted?.();
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  return (
    <Card>
      <CardHeader title="Faculty Evaluation" description="Score the candidate and submit feedback." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Communication"
            type="number"
            min={0}
            max={100}
            value={communicationScore}
            onChange={(e) => setCommunicationScore(e.target.value)}
          />
          <Input
            label="Technical"
            type="number"
            min={0}
            max={100}
            value={technicalScore}
            onChange={(e) => setTechnicalScore(e.target.value)}
          />
          <Input
            label="Confidence"
            type="number"
            min={0}
            max={100}
            value={confidenceScore}
            onChange={(e) => setConfidenceScore(e.target.value)}
          />
        </div>
        <textarea
          rows={3}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Constructive interview feedback..."
          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        <Button type="submit" loading={mutation.isPending}>
          Submit Evaluation
        </Button>
      </form>
    </Card>
  );
}
