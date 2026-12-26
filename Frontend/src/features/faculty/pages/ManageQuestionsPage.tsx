import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { useToast } from '../../../shared/components/Toast';

export default function ManageQuestionsPage() {
  const toast = useToast();
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [category, setCategory] = useState('APTITUDE');
  const [csvText, setCsvText] = useState('');

  const importMutation = useMutation({
    mutationFn: () => {
      const payload =
        format === 'json'
          ? csvText.trim()
          : csvText
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) =>
                /^(APTITUDE|COMMUNICATION|MOCK_INTERVIEW|CODING|GD),/i.test(line)
                  ? line
                  : `${category},${line}`
              )
              .join('\n');
      return apiPost<{ success: boolean; message?: string }>('/faculty/questions/import', {
        csvText: payload,
        listType: format
      });
    },
    onSuccess: (res) => {
      toast.success(res.message || 'Questions imported successfully.');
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
          description={
            format === 'csv'
              ? 'One per line: Question Text,Option1;Option2;Option3;Option4,CorrectOption (category is auto-added).'
              : 'JSON array of { category, question_text, options, correct_answer } objects.'
          }
        />
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select
              aria-label="Import format"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'csv' | 'json')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
            </select>
            {format === 'csv' && (
              <select
                aria-label="Question category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="APTITUDE">Aptitude</option>
                <option value="COMMUNICATION">Communication</option>
                <option value="MOCK_INTERVIEW">Mock Interview</option>
              </select>
            )}
          </div>
          <textarea
            rows={8}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={
              format === 'csv'
                ? 'What is 15% of 200?,20;30;40;50,30'
                : '[{"category":"APTITUDE","question_text":"What is 15% of 200?","options":["20","30","40","50"],"correct_answer":"30"}]'
            }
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
