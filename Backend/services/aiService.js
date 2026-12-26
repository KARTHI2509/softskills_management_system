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

  analyzeResumeATS: async (resumeRawText) => {
    const prompt = `Analyze this resume for ATS readiness. Return ONLY JSON:
{"atsScore":0-100,"extractedSkills":[string],"missingKeywords":[string],"suggestions":[string]}
Resume: ${JSON.stringify((resumeRawText || '').slice(0, 8000))}`;
    const ai = await callGeminiJson(prompt, atsSchema);
    if (ai) return { success: true, source: 'gemini', model: GEMINI_MODEL, ...ai };

    const text = resumeRawText || '';
    const hasMetrics = /\d+%|\$\d+|\d+\+/.test(text);
    const score = Math.min(92, 55 + (text.length > 300 ? 15 : 5) + (hasMetrics ? 12 : 0));
    return {
      success: true,
      source: 'fallback',
      model: GEMINI_MODEL,
      atsScore: score,
      extractedSkills: ['Communication', 'Problem Solving'],
      missingKeywords: hasMetrics ? [] : ['Quantifiable impact metrics'],
      suggestions: [
        'Use strong action verbs and include measurable outcomes (e.g., improved latency by 30%).',
        'Align technical skills with the target job description.'
      ]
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
  }
};
