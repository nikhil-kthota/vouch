// The only place the app talks to Gemini. Server-side only: the key never reaches the browser.

import { GoogleGenAI } from '@google/genai';
import { RESPONSE_SCHEMA, buildPrompt } from '../extraction.js';

// Tried in order. Model availability changes (older models get retired for new keys, newer ones
// are sometimes overloaded), so a not-found / overloaded / rate-limited model falls through to the next.
// GEMINI_MODEL, if set, is tried first.
const DEFAULT_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
const modelChain = () => [...new Set([process.env.GEMINI_MODEL, ...DEFAULT_MODELS].filter(Boolean))];

export class ExtractionError extends Error {
  constructor(message, status = 502, hint) {
    super(message);
    this.status = status;
    this.hint = hint;
  }
}

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function modelName() {
  return modelChain()[0];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function classify(err) {
  const status = Number(err?.status || err?.code || err?.response?.status) || 0;
  const msg = String(err?.message || err);
  if (status === 404 || /"NOT_FOUND"|no longer available/.test(msg)) return { kind: 'model' };
  if (status === 429 || /RESOURCE_EXHAUSTED/.test(msg)) return { kind: 'rate' };
  if (status === 401 || status === 403 || (status === 400 && /API key/i.test(msg))) return { kind: 'key' };
  if (status >= 500 || /UNAVAILABLE|overloaded|high demand|timed? ?out|fetch failed/i.test(msg)) return { kind: 'server' };
  if (/malformed JSON|Empty response/.test(msg)) return { kind: 'output' };
  return { kind: 'unknown' };
}

/**
 * Send the document to Gemini and return the parsed JSON answer.
 * Retries once on transient failures or unparseable output. Never invents a fallback answer:
 * if reading fails, the clerk is told so.
 */
export async function extractWithGemini({ base64, mimeType, region }) {
  if (!geminiConfigured()) {
    throw new ExtractionError('The AI reader is not configured on this server.', 503, 'Set GEMINI_API_KEY in your environment (see README).');
  }
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  let lastErr;
  let sawRate = false;

  for (const model of modelChain()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ inlineData: { mimeType, data: base64 } }, { text: buildPrompt(region) }] }],
          config: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0,
          },
        });
        const text = res.text;
        if (!text) throw Object.assign(new Error('Empty response from model'), { status: 502 });
        try {
          return { raw: JSON.parse(text), model };
        } catch {
          throw Object.assign(new Error('Model returned malformed JSON'), { status: 502 });
        }
      } catch (err) {
        lastErr = err;
        const { kind } = classify(err);
        if (kind === 'key') throw new ExtractionError('Gemini rejected the API key.', 502, 'Check GEMINI_API_KEY is correct and active.');
        if (kind === 'rate') sawRate = true;
        // One retry on the same model for transient problems, then move to the next model.
        if (attempt === 0 && (kind === 'server' || kind === 'output' || kind === 'rate')) {
          await sleep(kind === 'rate' ? 3000 : 1200);
          continue;
        }
        break;
      }
    }
  }
  if (sawRate) throw new ExtractionError('The AI reader is busy (rate limit reached).', 429, 'Wait a minute and try again.');
  throw new ExtractionError("Couldn't read this document.", 502, String(lastErr?.message || lastErr).slice(0, 300));
}
