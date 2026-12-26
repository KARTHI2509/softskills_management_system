import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface FacultyTask {
  task_id: string;
  title: string;
  description: string;
  task_type: string;
  due_date: string | null;
}

interface SubmissionRow {
  assignment_id: string;
  student_id: string;
  student_name?: string;
  name?: string;
  roll_no?: string;
  status: string;
  submission_text?: string | null;
  submission_url?: string | null;
  score?: number | null;
  feedback?: string | null;
}

export default function FacultyTaskManagerPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskType, setTaskType] = useState('MOCK_INTERVIEW');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [grades, setGrades] = useState<Record<string, { score: string; feedback: string }>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['faculty', 'tasks'],
    queryFn: () => apiGet<{ success: boolean; tasks: FacultyTask[] }>('/faculty/tasks')
  });

  const { data: myStudentsData } = useQuery({
    queryKey: ['faculty', 'my-students'],
    queryFn: () =>
      apiGet<{ success: boolean; students: { user_id: string; name: string }[] }>(
        '/faculty/my-students'
      )
  });

  const { data: subsData, isLoading: loadingSubs } = useQuery({
    queryKey: ['faculty', 'task-submissions', selectedTaskId],
    queryFn: () =>
      apiGet<{ success: boolean; submissions: SubmissionRow[] }>(
        `/faculty/tasks/${selectedTaskId}/submissions`
      ),
    enabled: Boolean(selectedTaskId)
  });

  const createMutation = useMutation({
    mutationFn: () => apiPost('/faculty/tasks', { title, description, task_type: taskType }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faculty', 'tasks'] });
      setTitle('');
      setDescription('');
      toast.success('Task created.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const assignBatchMutation = useMutation({
    mutationFn: (taskId: string) => {
      const studentIds = (myStudentsData?.students ?? []).map((s) => s.user_id);
      if (studentIds.length === 0) {
        throw new Error('Assign students to your batch on the Faculty Hub first.');
      }
      return apiPost(`/faculty/tasks/${taskId}/assign`, { studentIds });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faculty'] });
      toast.success('Task assigned to your batch.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const gradeMutation = useMutation({
    mutationFn: ({
      taskId,
      studentId,
      score,
      feedback
    }: {
      taskId: string;
      studentId: string;
      score: number;
      feedback: string;
    }) => apiPut(`/faculty/tasks/${taskId}/evaluate/${studentId}`, { score, feedback }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faculty'] });
      toast.success('Submission graded!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/faculty/tasks/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faculty', 'tasks'] });
      if (selectedTaskId) setSelectedTaskId(null);
      toast.success('Task deleted.');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  if (isLoading) return <PageSkeleton />;
  const tasks = data?.tasks ?? [];
  const submissions = subsData?.submissions ?? [];
  const batchCount = myStudentsData?.students?.length ?? 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Faculty Task Manager</h1>

      <Card>
        <CardHeader title="Create New Task" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Task Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Type
              </label>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="MOCK_INTERVIEW">Mock Interview</option>
                <option value="GD_PRACTICE">GD Practice</option>
                <option value="APTITUDE_TEST">Aptitude Test</option>
                <option value="RESUME_REVIEW">Resume Review</option>
                <option value="CODING_CHALLENGE">Coding Challenge</option>
              </select>
            </div>
          </div>
          <Input
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Button type="submit" loading={createMutation.isPending}>
            Create Task
          </Button>
        </form>
      </Card>

      <Card>
        <CardHeader title="Existing Tasks" />
        {tasks.length === 0 ? (
          <EmptyState title="No tasks created" description="Create a task above to assign to students." />
        ) : (
          <ul className="space-y-3">
            {tasks.map((t) => (
              <li
                key={t.task_id}
                className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{t.title}</p>
                    <p className="text-xs text-slate-500">{t.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{t.task_type}</Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setSelectedTaskId((cur) => (cur === t.task_id ? null : t.task_id))
                      }
                    >
                      {selectedTaskId === t.task_id ? 'Hide Submissions' : 'Grade Submissions'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={batchCount === 0}
                      loading={assignBatchMutation.isPending}
                      onClick={() => assignBatchMutation.mutate(t.task_id)}
                    >
                      Assign to Batch ({batchCount})
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteMutation.mutate(t.task_id)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                {selectedTaskId === t.task_id && (
                  <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                    {loadingSubs ? (
                      <p className="text-xs text-slate-500">Loading submissions...</p>
                    ) : submissions.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No students assigned to this task yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {submissions.map((sub) => {
                          const draft = grades[sub.student_id] ?? {
                            score: sub.score != null ? String(sub.score) : '80',
                            feedback: sub.feedback || ''
                          };
                          return (
                            <div
                              key={sub.assignment_id || sub.student_id}
                              className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-950"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium">
                                  {sub.student_name || sub.name || 'Student'}{' '}
                                  {sub.roll_no ? `(${sub.roll_no})` : ''}
                                </span>
                                <Badge variant={sub.status === 'EVALUATED' ? 'success' : 'warning'}>
                                  {sub.status}
                                </Badge>
                              </div>
                              {sub.submission_text && (
                                <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
                                  {sub.submission_text}
                                </p>
                              )}
                              {sub.submission_url && (
                                <a
                                  href={sub.submission_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-1 inline-block text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                                >
                                  View Submission Link
                                </a>
                              )}
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  aria-label="Score"
                                  value={draft.score}
                                  onChange={(e) =>
                                    setGrades((prev) => ({
                                      ...prev,
                                      [sub.student_id]: { ...draft, score: e.target.value }
                                    }))
                                  }
                                  className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                />
                                <input
                                  type="text"
                                  placeholder="Feedback..."
                                  value={draft.feedback}
                                  onChange={(e) =>
                                    setGrades((prev) => ({
                                      ...prev,
                                      [sub.student_id]: { ...draft, feedback: e.target.value }
                                    }))
                                  }
                                  className="min-w-48 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                />
                                <Button
                                  size="sm"
                                  loading={gradeMutation.isPending}
                                  onClick={() =>
                                    gradeMutation.mutate({
                                      taskId: t.task_id,
                                      studentId: sub.student_id,
                                      score: Math.min(100, Math.max(0, Number(draft.score) || 0)),
                                      feedback: draft.feedback
                                    })
                                  }
                                >
                                  Save Grade
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
