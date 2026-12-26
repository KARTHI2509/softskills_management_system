import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mic, MicOff, MessageSquarePlus, Video } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface MockQuestion {
  id?: string;
  question_id?: string;
  text?: string;
  question_text?: string;
}

interface AiFeedback {
  score: number;
  source?: 'gemini' | 'fallback';
  clarityScore?: number;
  structureScore?: number;
  fillerWordCount?: number;
  fillerWordsFound?: string[];
  strengths?: string[];
  suggestions?: string[];
  nextQuestion?: string;
}

interface InterviewHistoryItem {
  interview_id: string;
  score: number | null;
  status: string;
  date: string;
}

interface Turn {
  question: string;
  answer: string;
  score: number;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function MockInterviewPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [selectedQuestion, setSelectedQuestion] = useState('');
  const [activeFollowUp, setActiveFollowUp] = useState('');
  const [responseText, setResponseText] = useState('');
  const [evaluation, setEvaluation] = useState<AiFeedback | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  const currentPrompt =
    activeFollowUp || selectedQuestion || 'Tell me about yourself and your key strengths.';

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
      apiPost<{ success: boolean } & AiFeedback>('/mock-interview/follow-up', {
        question: currentPrompt,
        responseText,
        targetRole,
        history: turns.map((t) => ({ question: t.question, answer: t.answer }))
      }),
    onSuccess: (res) => {
      setEvaluation(res);
      setTurns((prev) => [...prev, { question: currentPrompt, answer: responseText, score: res.score }]);
      if (res.nextQuestion) setActiveFollowUp(res.nextQuestion);
      setResponseText('');
      qc.invalidateQueries({ queryKey: ['mock-interview', 'history'] });
      toast.success('AI feedback & follow-up generated!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const idx = event.results.length - 1;
      const chunk = event.results[idx]?.[0]?.transcript || '';
      if (chunk) setResponseText((prev) => `${prev}${prev ? ' ' : ''}${chunk}`);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  if (loadingQ || loadingH) return <PageSkeleton />;

  const questions = qData?.questions ?? [];
  const history = hData?.history ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">AI Mock Interview</h1>
        <div className="w-60">
          <Input
            label="Target Role"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Software Engineer"
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-2">
          <CardHeader
            title="Conversational Practice"
            description="Type or speak your answer to get Gemini AI scoring and realistic follow-up questions."
          />

          {questions.length > 0 && !activeFollowUp && (
            <select
              aria-label="Interview question"
              value={selectedQuestion}
              onChange={(e) => setSelectedQuestion(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Tell me about yourself and your key strengths.</option>
              {questions.map((q, idx) => {
                const label = q.question_text || q.text || '';
                return (
                  <option key={q.question_id || q.id || `q-${idx}`} value={label}>
                    {label}
                  </option>
                );
              })}
            </select>
          )}

          <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3.5 text-sm">
            <p className="text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-400">
              {activeFollowUp ? 'Follow-Up Question' : 'Current Question'}
            </p>
            <p className="mt-1 font-medium text-slate-900 dark:text-white">{currentPrompt}</p>
          </div>

          <textarea
            rows={5}
            value={responseText}
            onChange={(e) => setResponseText(e.target.value)}
            placeholder="Type or click Voice Input to speak your answer using the STAR method..."
            className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />

          <div className="flex flex-wrap items-center gap-3">
            <Button
              loading={evalMutation.isPending}
              disabled={!responseText.trim()}
              onClick={() => evalMutation.mutate()}
            >
              Analyze & Ask Follow-Up
            </Button>
            <Button type="button" variant={listening ? 'danger' : 'outline'} onClick={toggleVoice}>
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {listening ? 'Stop Recording' : 'Voice Input'}
            </Button>
            {(activeFollowUp || turns.length > 0) && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setActiveFollowUp('');
                  setTurns([]);
                  setEvaluation(null);
                }}
              >
                <MessageSquarePlus className="h-4 w-4" />
                New Session
              </Button>
            )}
          </div>

          {evaluation && (
            <div className="space-y-4 rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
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
                {evaluation.source && (
                  <Badge variant={evaluation.source === 'gemini' ? 'success' : 'warning'}>
                    {evaluation.source === 'gemini' ? 'Powered by Gemini' : 'Offline Fallback'}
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
                  <p className="font-semibold text-amber-600 dark:text-amber-400">Improvement Tips</p>
                  <ul className="mt-1 list-disc pl-5 text-slate-700 dark:text-slate-300">
                    {evaluation.suggestions.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {turns.length > 1 && (
            <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase text-slate-500">Session Transcript</p>
              {turns.map((t, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">Q{i + 1}: {t.question}</span>
                    <Badge variant="info">{t.score}%</Badge>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">{t.answer}</p>
                </div>
              ))}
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
