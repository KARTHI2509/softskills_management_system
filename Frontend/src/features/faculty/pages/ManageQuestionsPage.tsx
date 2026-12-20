import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { useToast } from '../../../shared/components/Toast';

export default function ManageQuestionsPage() {
  const toast = useToast();
  const [listType, setListType] = useState('APTITUDE');
  const [csvText, setCsvText] = useState('');

  const importMutation = useMutation({
    mutationFn: () => apiPost('/faculty/questions/import', { csvText, listType }),
    onSuccess: () => {
      toast.success('Questions imported successfully.');
      setCsvText('');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to import questions.'))
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Question Bank</h1>
      <Card>
        <CardHeader
          title="Bulk Import Questions"
          description="Paste CSV lines: question_text,optionA,optionB,optionC,optionD,correct_answer"
        />
        <div className="space-y-4">
          <select
            aria-label="Question category"
            value={listType}
            onChange={(e) => setListType(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="APTITUDE">Aptitude</option>
            <option value="COMMUNICATION">Communication</option>
            <option value="MOCK_INTERVIEW">Mock Interview</option>
          </select>
          <textarea
            rows={8}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="What is 15% of 200?,20,30,40,50,30"
            className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <Button
            loading={importMutation.isPending}
            disabled={!csvText.trim()}
            onClick={() => importMutation.mutate()}
          >
            Import Questions
          </Button>
        </div>
      </Card>
    </div>
  );
}
