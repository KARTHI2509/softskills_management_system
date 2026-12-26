import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Mic, MicOff, RotateCcw, Volume2, AlertCircle } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { useToast } from '../../../shared/components/Toast';

interface Exercise {
  question_id?: string;
  id?: string;
  question_text?: string;
  prompt?: string;
  title?: string;
}

interface WordMatch {
  word: string;
  status: 'matched' | 'missed';
}

interface EvalResult {
  score?: number;
  accuracy?: number;
  isCorrect?: boolean;
  source?: 'gemini' | 'fallback' | 'local';
  wordComparison?: WordMatch[];
  matchedWords?: string[];
  missedWords?: string[];
  extraWords?: string[];
  feedback?: string;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PRACTICE_SENTENCES = [
  'Good morning everyone, thank you for giving me this opportunity to introduce myself.',
  'During my final year project, I collaborated with four teammates to deliver the application on time.',
  'I am a quick learner who enjoys solving complex problems using structured engineering practices.',
  'Effective communication and active listening help teams resolve conflicts smoothly.',
  'I carefully prioritize my tasks based on urgency and impact to meet every deadline.'
];

export default function CommunicationPage() {
  const toast = useToast();
  const [mode, setMode] = useState<'sentence' | 'prompt'>('sentence');
  const [targetSentence, setTargetSentence] = useState(PRACTICE_SENTENCES[0]);
  const [selectedExerciseId, setSelectedExerciseId] = useState('');
  const [selectedPrompt, setSelectedPrompt] = useState('');
  const [responseText, setResponseText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [speechLang, setSpeechLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [result, setResult] = useState<EvalResult | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // ignore already-stopped instance
        }
      }
    };
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ['communication', 'exercises'],
    queryFn: () => apiGet<{ success: boolean; exercises: Exercise[] }>('/communication/exercises')
  });

  const submitMutation = useMutation({
    mutationFn: () => {
      const spoken = responseText.trim();
      if (mode === 'sentence') {
        return apiPost<{ success: boolean } & EvalResult>('/communication/submit', {
          targetSentence: targetSentence.trim(),
          answerText: spoken,
          responseText: spoken
        });
      }
      return apiPost<{ success: boolean } & EvalResult>('/communication/submit', {
        exerciseId: selectedExerciseId || undefined,
        prompt: selectedPrompt || undefined,
        answerText: spoken,
        responseText: spoken
      });
    },
    onSuccess: (res) => {
      setResult(res);
      if (mode === 'sentence') {
        if (res.isCorrect) {
          toast.success(`Great pronunciation! ${res.accuracy ?? res.score}% match.`);
        } else {
          toast.info(`Evaluated: ${res.accuracy ?? res.score}% match. Review highlighted words.`);
        }
      } else {
        toast.success('Communication response evaluated!');
      }
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const stopMic = () => {
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore stop race
      }
    }
    setListening(false);
    setInterimText('');
  };

  const toggleMic = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error('Microphone speech-to-text is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    if (listening) {
      stopMic();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = speechLang;
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript || '';
          if (item?.isFinal) {
            finalChunk += `${text} `;
          } else {
            interimChunk += text;
          }
        }
        if (finalChunk.trim()) {
          setResponseText((prev) => `${prev}${prev ? ' ' : ''}${finalChunk.trim()}`);
        }
        setInterimText(interimChunk.trim());
      };

      rec.onerror = (event) => {
        setListening(false);
        setInterimText('');
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          toast.error('Microphone permission denied. Please allow mic access in your browser.');
        } else if (event?.error && event.error !== 'aborted' && event.error !== 'no-speech') {
          toast.error(`Speech recognition error: ${event.error}`);
        }
      };

      rec.onend = () => {
        setListening(false);
        setInterimText('');
      };

      recRef.current = rec;
      rec.start();
      setListening(true);
      setResult(null);
    } catch {
      setListening(false);
      toast.error('Could not start microphone. Check browser permissions and try again.');
    }
  };

  const speakTarget = () => {
    if (!('speechSynthesis' in window) || !targetSentence.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(targetSentence);
    utter.lang = speechLang;
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  };

  if (isLoading) return <PageSkeleton />;
  const exercises = data?.exercises ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Communication Practice
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Speak into the microphone to convert your voice to text and check sentence accuracy.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => {
              stopMic();
              setMode('sentence');
              setResult(null);
              setResponseText('');
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              mode === 'sentence'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Read Aloud (Mic Check)
          </button>
          <button
            type="button"
            onClick={() => {
              stopMic();
              setMode('prompt');
              setResult(null);
              setResponseText('');
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              mode === 'prompt'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Prompt Response
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader
            title={mode === 'sentence' ? 'Practice Sentences' : 'Prompts'}
            description={
              mode === 'sentence'
                ? 'Choose a sentence to read aloud or write your own.'
                : 'Select a question to answer.'
            }
          />
          {mode === 'sentence' ? (
            <div className="space-y-2">
              {PRACTICE_SENTENCES.map((sentence, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    stopMic();
                    setTargetSentence(sentence);
                    setResponseText('');
                    setResult(null);
                  }}
                  className={`w-full rounded-xl border p-3 text-left text-sm transition ${
                    targetSentence === sentence
                      ? 'border-indigo-600 bg-indigo-500/10 font-medium text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {sentence}
                </button>
              ))}
            </div>
          ) : exercises.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No communication prompts in the question bank yet.
            </p>
          ) : (
            <div className="space-y-2">
              {exercises.map((ex, idx) => {
                const text = ex.question_text || ex.prompt || ex.title || `Exercise ${idx + 1}`;
                const id = ex.question_id || ex.id || '';
                return (
                  <button
                    key={id || idx}
                    type="button"
                    onClick={() => {
                      stopMic();
                      setSelectedExerciseId(id);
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
          )}
        </Card>

        <Card className="space-y-4 lg:col-span-2">
          <CardHeader
            title={mode === 'sentence' ? 'Speak & Check Accuracy' : 'Your Response'}
            description={
              mode === 'sentence'
                ? 'Tap Start Mic, read the target sentence clearly, then click Check My Speech.'
                : selectedPrompt || 'Select a prompt on the left or speak your answer.'
            }
          />

          {mode === 'sentence' && (
            <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Target Sentence (editable)
                </span>
                <Button type="button" size="sm" variant="outline" onClick={speakTarget}>
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </Button>
              </div>
              <textarea
                rows={2}
                value={targetSentence}
                onChange={(e) => {
                  setTargetSentence(e.target.value);
                  setResult(null);
                }}
                placeholder="Type or select a sentence to practice..."
                className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant={listening ? 'danger' : 'outline'}
              onClick={toggleMic}
            >
              {listening ? (
                <>
                  <MicOff className="h-4 w-4 animate-pulse" /> Stop Listening
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" /> Start Mic
                </>
              )}
            </Button>

            <select
              aria-label="Speech language"
              value={speechLang}
              onChange={(e) => setSpeechLang(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="en-IN">English (India)</option>
              <option value="en-US">English (US)</option>
              <option value="en-GB">English (UK)</option>
            </select>

            {(responseText || result) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  stopMic();
                  setResponseText('');
                  setInterimText('');
                  setResult(null);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Clear
              </Button>
            )}

            {listening && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                Listening… speak clearly
              </span>
            )}
          </div>

          {interimText && (
            <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs italic text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Hearing: {interimText}
            </p>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {mode === 'sentence' ? 'What we heard (you can also type/edit)' : 'Your spoken or typed response'}
            </label>
            <textarea
              rows={4}
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              placeholder={
                mode === 'sentence'
                  ? 'Click "Start Mic" and read the target sentence out loud...'
                  : 'Click "Start Mic" to dictate or type your structured response...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center gap-3">
            <Button
              loading={submitMutation.isPending}
              disabled={
                !responseText.trim() || (mode === 'sentence' && !targetSentence.trim())
              }
              onClick={() => {
                stopMic();
                submitMutation.mutate();
              }}
            >
              {mode === 'sentence' ? 'Check My Speech' : 'Evaluate Delivery'}
            </Button>
          </div>

          {result && (
            <div
              className={`space-y-3 rounded-xl border p-4 text-sm ${
                mode === 'sentence'
                  ? result.isCorrect
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-amber-500/30 bg-amber-500/10'
                  : 'border-indigo-500/20 bg-indigo-500/10'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                {mode === 'sentence' ? (
                  <Badge variant={result.isCorrect ? 'success' : 'warning'}>
                    {result.isCorrect ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <AlertCircle className="h-3.5 w-3.5" /> Needs Practice
                      </span>
                    )}
                  </Badge>
                ) : null}
                {(result.accuracy !== undefined || result.score !== undefined) && (
                  <Badge variant="info">
                    {mode === 'sentence'
                      ? `Accuracy: ${result.accuracy ?? result.score}%`
                      : `Score: ${result.score}/100`}
                  </Badge>
                )}
                {result.source && (
                  <Badge variant={result.source === 'gemini' ? 'success' : 'default'}>
                    {result.source === 'gemini'
                      ? 'Gemini AI'
                      : result.source === 'local'
                      ? 'Word-Level Check'
                      : 'Offline Fallback'}
                  </Badge>
                )}
              </div>

              {mode === 'sentence' && result.wordComparison && result.wordComparison.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Word-by-Word Comparison
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.wordComparison.map((item, idx) => (
                      <span
                        key={idx}
                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                          item.status === 'matched'
                            ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-500/20 text-rose-800 line-through dark:text-rose-200'
                        }`}
                      >
                        {item.word}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {mode === 'sentence' && result.extraWords && result.extraWords.length > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">Extra words heard:</span>{' '}
                  {result.extraWords.join(', ')}
                </p>
              )}

              <p className="text-slate-700 dark:text-slate-200">
                {result.feedback || 'Response recorded and scored.'}
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
