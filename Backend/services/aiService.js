const { GoogleGenerativeAI } = require('@google/generative-ai');
const { z } = require('zod');
require('dotenv').config();

const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
const AI_TIMEOUT_MS = 15_000;
const AI_MAX_RETRIES = 2;

const FILLER_WORDS = ['um', 'uh', 'like', 'you know', 'basically', 'actually', 'literally', 'so yeah'];

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey.includes('placeholder')) return null;
  try {
    return new GoogleGenerativeAI(apiKey);
  } catch {
    return null;
  }
}

async function withTimeout(promise, ms) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Gemini request timed out')), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls Gemini with a pinned model, timeout, retries, and Zod schema validation.
 * @template T
 * @param {string} prompt
 * @param {import('zod').ZodType<T>} schema
 * @returns {Promise<T | null>}
 */
async function callGeminiJson(prompt, schema) {
  const genAI = getGeminiClient();
  if (!genAI) return null;

  for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt++) {
    try {
      const model = genAI.getGenerativeModel({
        model: GEMINI_MODEL,
        generationConfig: { responseMimeType: 'application/json' }
      });
      const result = await withTimeout(model.generateContent(prompt), AI_TIMEOUT_MS);
      const raw = result.response.text().replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(raw);
      return schema.parse(parsed);
    } catch (err) {
      const isLast = attempt === AI_MAX_RETRIES;
      if (isLast) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[AI] Falling back to deterministic engine (${GEMINI_MODEL}): ${msg}`);
        return null;
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  return null;
}

function countFillerWords(text) {
  const lower = (text || '').toLowerCase();
  const found = [];
  let total = 0;
  for (const word of FILLER_WORDS) {
    const matches = lower.match(new RegExp(`\\b${word}\\b`, 'g'));
    if (matches && matches.length > 0) {
      total += matches.length;
      found.push(word);
    }
  }
  return { count: total, found };
}

const interviewSchema = z.object({
  score: z.number().min(0).max(100),
  clarityScore: z.number().min(0).max(100).default(75),
  structureScore: z.number().min(0).max(100).default(75),
  grammarScore: z.number().min(0).max(100).default(80),
  pronunciationScore: z.number().min(0).max(100).default(80),
  fillerWordCount: z.number().int().min(0).default(0),
  fillerWordsFound: z.array(z.string()).default([]),
  strengths: z.array(z.string()).min(1),
  suggestions: z.array(z.string()).min(1)
});

const atsSchema = z.object({
  atsScore: z.number().min(0).max(100),
  extractedSkills: z.array(z.string()).default([]),
  missingKeywords: z.array(z.string()).default([]),
  suggestions: z.array(z.string()).min(1)
});

const rewriteSchema = z.object({
  rewrittenText: z.string().min(1)
});

const gdSchema = z.object({
  score: z.number().min(0).max(100),
  feedback: z.string().min(1),
  counterArgument: z.string().min(1)
});

const subjectiveSchema = z.object({
  score: z.number().min(0).max(100),
  feedback: z.string().min(1)
});

const codingSchema = z.object({
  passed: z.number().int().min(0),
  total: z.number().int().min(1),
  score: z.number().min(0).max(100),
  feedback: z.string().min(1)
});

function isGeminiConfigured() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && !apiKey.includes('placeholder'));
}

function getAiStatus() {
  return {
    configured: isGeminiConfigured(),
    model: GEMINI_MODEL
  };
}

module.exports = {
  GEMINI_MODEL,
  isGeminiConfigured,
  getAiStatus,

  askCareerAdvisor: async (promptText) => {
    const genAI = getGeminiClient();
    if (!genAI) return { success: false, source: 'fallback', model: GEMINI_MODEL, answer: '' };

    for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt++) {
      try {
        const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
        const result = await withTimeout(model.generateContent(promptText), AI_TIMEOUT_MS);
        const answer = result.response.text().trim();
        if (answer) {
          return { success: true, source: 'gemini', model: GEMINI_MODEL, answer };
        }
      } catch (err) {
        if (attempt === AI_MAX_RETRIES) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(`[AI] Career advisor fallback (${GEMINI_MODEL}): ${msg}`);
        } else {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
    }
    return { success: false, source: 'fallback', model: GEMINI_MODEL, answer: '' };
  },

  evaluateInterviewResponse: async (question, responseText, _toneMetrics = {}) => {
    const clean = (responseText || '').trim();
    const localFillers = countFillerWords(clean);
    const prompt = `Evaluate this placement interview answer. Return ONLY valid JSON matching:
{"score":0-100,"clarityScore":0-100,"structureScore":0-100,"grammarScore":0-100,"pronunciationScore":0-100,"fillerWordCount":int,"fillerWordsFound":[string],"strengths":[string],"suggestions":[string]}
Question: ${JSON.stringify(question)}
Answer: ${JSON.stringify(clean)}`;

    const ai = await callGeminiJson(prompt, interviewSchema);
    if (ai) {
      return { success: true, source: 'gemini', model: GEMINI_MODEL, ...ai };
    }

    const words = clean.split(/\s+/).filter(Boolean).length;
    const hasStar = /(situation|task|action|result|implemented|built|achieved|improved)/i.test(clean);
    const base = words < 12 ? 48 : words < 45 ? 72 : 86;
    const score = Math.max(20, Math.min(100, base + (hasStar ? 6 : 0) - localFillers.count * 3));
    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      score,
      clarityScore: Math.max(40, score - localFillers.count * 4),
      structureScore: hasStar ? 85 : 62,
      grammarScore: words >= 15 ? 82 : 68,
      pronunciationScore: 80,
      fillerWordCount: localFillers.count,
      fillerWordsFound: localFillers.found,
      strengths:
        words < 12
          ? ['Concise opening statement.']
          : ['Clear explanation of your thought process.', hasStar ? 'Good STAR-aligned action verbs.' : 'Relevant core points.'],
      suggestions: [
        words < 30 ? 'Expand your answer with concrete metrics and outcomes.' : 'Tighten pacing and emphasize measurable results.',
        localFillers.count > 0
          ? `Reduce filler words (${localFillers.found.join(', ')}) by pausing briefly instead.`
          : 'Structure each example using Situation, Task, Action, and Result (STAR).'
      ]
    };
  },

  analyzeResumeATS: async (resumeRawText, jobDescription = '') => {
    const jd = String(jobDescription || '').trim();
    const prompt = `Analyze this resume for ATS readiness${jd ? ' against the target Job Description' : ''}. Return ONLY JSON:
{"atsScore":0-100,"jdMatchScore":0-100,"extractedSkills":[string],"missingKeywords":[string],"suggestions":[string]}
Resume: ${JSON.stringify((resumeRawText || '').slice(0, 8000))}${jd ? `\nJobDescription: ${JSON.stringify(jd.slice(0, 4000))}` : ''}`;
    const ai = await callGeminiJson(prompt, atsSchema.extend({ jdMatchScore: z.number().min(0).max(100).optional() }));
    if (ai) {
      return {
        success: true,
        source: 'gemini',
        model: GEMINI_MODEL,
        ...ai,
        jdMatchScore: jd ? (ai.jdMatchScore ?? ai.atsScore) : undefined
      };
    }

    const text = (resumeRawText || '').toLowerCase();
    const hasMetrics = /\d+%|\$\d+|\d+\+/.test(resumeRawText || '');
    const stop = new Set(['with', 'that', 'this', 'from', 'have', 'will', 'your', 'about', 'into', 'more', 'experience', 'using', 'team', 'work', 'good', 'strong', 'skills', 'knowledge', 'years', 'role', 'must', 'preferred', 'ability']);
    const jdWords = jd
      ? Array.from(
          new Set(
            (jd.toLowerCase().match(/\b[a-z][a-z0-9+#.-]{2,}\b/g) || []).filter((w) => !stop.has(w))
          )
        ).slice(0, 20)
      : [];
    const matched = jdWords.filter((w) => text.includes(w));
    const missing = jdWords.filter((w) => !text.includes(w)).slice(0, 8);
    const jdMatchScore = jdWords.length > 0 ? Math.round((matched.length / jdWords.length) * 100) : undefined;
    const baseScore = Math.min(92, 55 + ((resumeRawText || '').length > 300 ? 15 : 5) + (hasMetrics ? 12 : 0));
    const atsScore = jdMatchScore !== undefined ? Math.round(baseScore * 0.5 + jdMatchScore * 0.5) : baseScore;

    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      atsScore,
      jdMatchScore,
      extractedSkills: matched.length > 0 ? matched.slice(0, 10) : ['Communication', 'Problem Solving'],
      missingKeywords: missing.length > 0 ? missing : hasMetrics ? [] : ['Quantifiable impact metrics'],
      suggestions: [
        missing.length > 0
          ? `Add missing Job Description keywords naturally: ${missing.slice(0, 5).join(', ')}.`
          : 'Use strong action verbs and include measurable outcomes (e.g., improved latency by 30%).',
        'Align technical skills and project bullet points with the target job description.'
      ]
    };
  },

  evaluateInterviewFollowUp: async (question, responseText, history = [], targetRole = 'Software Engineer') => {
    const clean = String(responseText || '').trim();
    const localFillers = countFillerWords(clean);
    const followUpSchema = interviewSchema.extend({
      nextQuestion: z.string().min(5)
    });
    const recentContext = Array.isArray(history)
      ? history
          .slice(-4)
          .map((h) => `Q: ${String(h?.question || '').slice(0, 200)} | A: ${String(h?.answer || '').slice(0, 300)}`)
          .join('\n')
      : '';
    const prompt = `You are a campus placement interviewer for a "${targetRole}" role. Evaluate the student's latest answer and ask ONE realistic, deeper follow-up question. Return ONLY valid JSON:
{"score":0-100,"clarityScore":0-100,"structureScore":0-100,"grammarScore":0-100,"pronunciationScore":0-100,"fillerWordCount":int,"fillerWordsFound":[string],"strengths":[string],"suggestions":[string],"nextQuestion":string}
${recentContext ? `Prior turns:\n${recentContext}\n` : ''}Current Question: ${JSON.stringify(question)}
Student Answer: ${JSON.stringify(clean)}`;

    const ai = await callGeminiJson(prompt, followUpSchema);
    if (ai) {
      return { success: true, source: 'gemini', model: GEMINI_MODEL, ...ai };
    }

    const words = clean.split(/\s+/).filter(Boolean).length;
    const hasStar = /(situation|task|action|result|implemented|built|achieved|improved)/i.test(clean);
    const base = words < 12 ? 50 : words < 45 ? 74 : 86;
    const score = Math.max(20, Math.min(100, base + (hasStar ? 6 : 0) - localFillers.count * 3));
    const fallbackFollowUps = [
      `Interesting point! What was the biggest technical or team challenge you faced there, and how did you measure success?`,
      `If you had to solve that same problem again for a ${targetRole} team at 10x scale, what would you change?`,
      `Can you walk through a specific decision or trade-off you made in that example?`
    ];
    const nextQuestion = fallbackFollowUps[(Array.isArray(history) ? history.length : 0) % fallbackFollowUps.length];

    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      score,
      clarityScore: Math.max(40, score - localFillers.count * 4),
      structureScore: hasStar ? 85 : 64,
      grammarScore: words >= 15 ? 82 : 68,
      pronunciationScore: 80,
      fillerWordCount: localFillers.count,
      fillerWordsFound: localFillers.found,
      strengths: [
        words < 12 ? 'Concise opening answer.' : 'Clear explanation of your experience.',
        hasStar ? 'Strong action-oriented phrasing.' : 'Relevant points covered.'
      ],
      suggestions: [
        words < 30 ? 'Add measurable outcomes or metrics to strengthen your answer.' : 'Keep pacing crisp and highlight your individual contribution.',
        localFillers.count > 0
          ? `Reduce filler words (${localFillers.found.join(', ')}) by pausing briefly.`
          : 'Structure answers with Situation, Task, Action, and Result (STAR).'
      ],
      nextQuestion
    };
  },

  rewriteResumeSection: async (sectionType, rawText) => {
    const prompt = `Rewrite this ${sectionType} resume section to be concise, ATS-friendly, and impact-focused. Return ONLY JSON: {"rewrittenText": string}
Text: ${JSON.stringify((rawText || '').slice(0, 4000))}`;
    const ai = await callGeminiJson(prompt, rewriteSchema);
    if (ai) return { success: true, source: 'gemini', model: GEMINI_MODEL, ...ai };
    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      rewrittenText: `Results-driven candidate with hands-on experience in ${(rawText || '').trim()}.`
    };
  },

  evaluateGDArgument: async (topic, stance, argument) => {
    const prompt = `Evaluate this Group Discussion argument. Return ONLY JSON:
{"score":0-100,"feedback":string,"counterArgument":string}
Topic: ${JSON.stringify(topic)} | Stance: ${JSON.stringify(stance)} | Argument: ${JSON.stringify(argument)}`;
    const ai = await callGeminiJson(prompt, gdSchema);
    if (ai) return { success: true, source: 'gemini', model: GEMINI_MODEL, ...ai };
    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      score: (argument || '').length > 60 ? 80 : 65,
      feedback: 'Clear viewpoint. Support your argument with a real-world data point or example.',
      counterArgument: `While ${topic} offers clear benefits, consider the implementation cost and scalability trade-offs.`
    };
  },

  evaluateSubjectiveAnswer: async (questionText, studentAnswer) => {
    const prompt = `Grade this answer (0-100). Return ONLY JSON: {"score":0-100,"feedback":string}
Question: ${JSON.stringify(questionText)} | Answer: ${JSON.stringify(studentAnswer)}`;
    const ai = await callGeminiJson(prompt, subjectiveSchema);
    if (ai) return { success: true, source: 'gemini', model: GEMINI_MODEL, ...ai };
    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      score: (studentAnswer || '').trim().length > 40 ? 78 : 55,
      feedback: 'Answer recorded. Add concrete examples to strengthen your explanation.'
    };
  },

  evaluateCodingChallenge: async (challengeTitle, challengeDescription, code, language, testCases = []) => {
    const total = Math.max(1, Array.isArray(testCases) ? testCases.length : 2);
    const prompt = `Evaluate this ${language} solution for "${challengeTitle}". Return ONLY JSON:
{"passed":int,"total":${total},"score":0-100,"feedback":string}
Description: ${JSON.stringify(challengeDescription)}
TestCases: ${JSON.stringify(testCases)}
Code: ${JSON.stringify((code || '').slice(0, 6000))}`;
    const ai = await callGeminiJson(prompt, codingSchema);
    if (ai) return { success: true, source: 'gemini', model: GEMINI_MODEL, ...ai };
    const hasReturn = /return\s+/i.test(code || '');
    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      passed: hasReturn ? total : 0,
      total,
      score: hasReturn ? 80 : 30,
      feedback: hasReturn
        ? 'Solution structure looks valid. Verify edge cases (empty input, duplicates).'
        : 'Missing return statement or core logic.'
    };
  },

  evaluateSpokenSentence: async (targetSentence, spokenText) => {
    const cleanWord = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '').trim();
    const tokenize = (s) =>
      String(s || '')
        .split(/\s+/)
        .map((raw) => ({ raw, norm: cleanWord(raw) }))
        .filter((t) => t.norm.length > 0);

    const targetTokens = tokenize(targetSentence);
    const spokenTokens = tokenize(spokenText);

    if (targetTokens.length === 0) {
      return {
        success: true,
        source: 'local',
        model: GEMINI_MODEL,
        score: 0,
        accuracy: 0,
        isCorrect: false,
        wordComparison: [],
        matchedWords: [],
        missedWords: [],
        extraWords: spokenTokens.map((t) => t.raw),
        feedback: 'Please enter or select a target sentence first.'
      };
    }

    // Order-aware Longest Common Subsequence (LCS) alignment
    const m = targetTokens.length;
    const n = spokenTokens.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (targetTokens[i].norm === spokenTokens[j].norm) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    const matchedTargetIdx = new Set();
    const matchedSpokenIdx = new Set();
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (targetTokens[i].norm === spokenTokens[j].norm) {
        matchedTargetIdx.add(i);
        matchedSpokenIdx.add(j);
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        i++;
      } else {
        j++;
      }
    }

    const wordComparison = targetTokens.map((t, idx) => ({
      word: t.raw.replace(/^[^\w']+|[^\w']+$/g, '') || t.raw,
      status: matchedTargetIdx.has(idx) ? 'matched' : 'missed'
    }));
    const matchedWords = wordComparison.filter((w) => w.status === 'matched').map((w) => w.word);
    const missedWords = wordComparison.filter((w) => w.status === 'missed').map((w) => w.word);
    const extraWords = spokenTokens
      .filter((_, idx) => !matchedSpokenIdx.has(idx))
      .map((t) => t.raw);

    const accuracy = Math.round((matchedWords.length / m) * 100);
    const extraPenaltyAllowance = Math.max(1, Math.floor(m * 0.25));
    const isCorrect = accuracy >= 85 && extraWords.length <= extraPenaltyAllowance;

    let feedback;
    if (accuracy === 100 && extraWords.length === 0) {
      feedback = 'Perfect match! You spoke every word clearly and accurately.';
    } else if (isCorrect) {
      feedback = `Good job (${accuracy}% match).${
        missedWords.length ? ` Watch these words: ${missedWords.join(', ')}.` : ''
      }${extraWords.length ? ` Minor extra words heard: ${extraWords.join(', ')}.` : ''}`;
    } else {
      feedback = `Needs practice (${accuracy}% match).${
        missedWords.length ? ` Missing/mispronounced: ${missedWords.join(', ')}.` : ''
      }${extraWords.length ? ` Extra words heard: ${extraWords.join(', ')}.` : ''}`;
    }

    let source = 'local';
    if (isGeminiConfigured()) {
      const tipPrompt = `Give ONE short encouraging coaching sentence (max 25 words) for a student practicing English reading aloud.
Target: ${JSON.stringify(targetSentence)}
Spoken: ${JSON.stringify(spokenText)}
Accuracy: ${accuracy}% | Missed: ${JSON.stringify(missedWords)} | Extra: ${JSON.stringify(extraWords)}
Return ONLY JSON: {"score":${accuracy},"feedback":string}`;
      const ai = await callGeminiJson(tipPrompt, subjectiveSchema);
      if (ai?.feedback) {
        feedback = ai.feedback;
        source = 'gemini';
      }
    }

    return {
      success: true,
      source,
      model: GEMINI_MODEL,
      score: accuracy,
      accuracy,
      isCorrect,
      wordComparison,
      matchedWords,
      missedWords,
      extraWords,
      feedback
    };
  }
};
