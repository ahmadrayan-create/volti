import {
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type GenerateContentConfig,
  type GenerateContentResponse,
  type Part,
  type Schema,
} from '@google/genai';

import {
  AGENT_MODEL,
  TRANSCRIBE_MODEL,
  TTS_MODEL,
} from '../config/models.js';

export const GEMINI_REASONING_MODEL = AGENT_MODEL;
export const GEMINI_TRANSCRIBE_MODEL = TRANSCRIBE_MODEL;
export const GEMINI_TTS_MODEL = TTS_MODEL;

const GEMINI_TIMEOUT_MS = 15_000;
const GEMINI_HEALTH_CACHE_TTL_MS = 60_000;

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | null = null;

export interface GeminiHealthStatus {
  gemini: 'live' | 'fallback';
  gemini_error?: string;
  model: string;
  latency_ms: number | null;
  checked_at: string;
}

let cachedHealth: {
  key: string | null;
  expiresAt: number;
  value: GeminiHealthStatus;
} | null = null;

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface CallGeminiParams {
  model?: string;
  systemPrompt?: string;
  userParts: Part[] | Content[] | string;
  tools?: FunctionDeclaration[];
  responseSchema?: Schema;
  responseMimeType?: string;
  responseModalities?: ('TEXT' | 'AUDIO')[];
  speechConfig?: GenerateContentConfig['speechConfig'];
  maxOutputTokens?: number;
  timeoutMs?: number;
  retries?: number;
}

export interface CallGeminiResult {
  response: GenerateContentResponse;
  text: string;
  latency_ms: number;
  model: string;
  retried: boolean;
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('invalid argument') ||
    lower.includes('400') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return false;
  }
  return (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('abort') ||
    lower.includes('429') ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('network') ||
    lower.includes('fetch failed')
  );
}

async function runWithTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Gemini API request timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function callGemini(params: CallGeminiParams): Promise<CallGeminiResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const model = params.model ?? AGENT_MODEL;
  const startedAt = Date.now();
  let retried = false;

  const contents: string | Content[] | { parts: Part[] } =
    typeof params.userParts === 'string'
      ? params.userParts
      : Array.isArray(params.userParts) &&
          params.userParts.length > 0 &&
          'role' in params.userParts[0]
        ? (params.userParts as Content[])
        : { parts: params.userParts as Part[] };

  const config: GenerateContentConfig = {};
  if (params.systemPrompt) {
    config.systemInstruction = params.systemPrompt;
  }
  if (params.tools && params.tools.length > 0) {
    config.tools = [{ functionDeclarations: params.tools }];
  }
  if (params.responseSchema) {
    config.responseMimeType = params.responseMimeType ?? 'application/json';
    config.responseSchema = params.responseSchema;
  } else if (params.responseMimeType) {
    config.responseMimeType = params.responseMimeType;
  }
  if (params.responseModalities) {
    config.responseModalities = params.responseModalities;
  }
  if (params.speechConfig) {
    config.speechConfig = params.speechConfig;
  }
  if (typeof params.maxOutputTokens === 'number') {
    config.maxOutputTokens = params.maxOutputTokens;
  }

  const maxAttempts = 1 + (params.retries ?? 1);
  const timeoutMs = params.timeoutMs ?? GEMINI_TIMEOUT_MS;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await runWithTimeout(
        (abortSignal) =>
          ai.models.generateContent({
            model,
            contents,
            config: {
              ...config,
              abortSignal,
            },
          }),
        timeoutMs,
      );

      return {
        response,
        text: (response.text ?? '').trim(),
        latency_ms: Math.max(1, Date.now() - startedAt),
        model,
        retried,
      };
    } catch (err) {
      if (attempt < maxAttempts - 1 && isTransientError(err)) {
        retried = true;
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      throw err;
    }
  }

  throw new Error('Gemini API call exhausted retries');
}

export async function checkGeminiHealth(forceRefresh = false): Promise<GeminiHealthStatus> {
  const currentKey = process.env.GEMINI_API_KEY?.trim() ?? null;
  const now = Date.now();

  if (
    !forceRefresh &&
    cachedHealth &&
    cachedHealth.key === currentKey &&
    now < cachedHealth.expiresAt
  ) {
    return cachedHealth.value;
  }

  if (!isGeminiConfigured()) {
    const value: GeminiHealthStatus = {
      gemini: 'fallback',
      gemini_error: 'GEMINI_API_KEY is not configured in the server environment.',
      model: AGENT_MODEL,
      latency_ms: null,
      checked_at: new Date().toISOString(),
    };
    cachedHealth = {
      key: currentKey,
      expiresAt: now + GEMINI_HEALTH_CACHE_TTL_MS,
      value,
    };
    return value;
  }

  try {
    const res = await callGemini({
      model: AGENT_MODEL,
      userParts: [{ text: '1' }],
      maxOutputTokens: 1,
      timeoutMs: 4_000,
      retries: 0,
    });
    const ok = Boolean(res.text || res.response.candidates?.length);
    const value: GeminiHealthStatus = ok
      ? {
          gemini: 'live',
          model: res.model,
          latency_ms: res.latency_ms,
          checked_at: new Date().toISOString(),
        }
      : {
          gemini: 'fallback',
          gemini_error: 'Gemini one-token health probe returned empty response.',
          model: res.model,
          latency_ms: res.latency_ms,
          checked_at: new Date().toISOString(),
        };
    cachedHealth = {
      key: currentKey,
      expiresAt: now + GEMINI_HEALTH_CACHE_TTL_MS,
      value,
    };
    return value;
  } catch (err) {
    const value: GeminiHealthStatus = {
      gemini: 'fallback',
      gemini_error: err instanceof Error ? err.message : 'Gemini probe failed',
      model: AGENT_MODEL,
      latency_ms: null,
      checked_at: new Date().toISOString(),
    };
    cachedHealth = {
      key: currentKey,
      expiresAt: now + GEMINI_HEALTH_CACHE_TTL_MS,
      value,
    };
    return value;
  }
}

export async function probeGeminiReachability(): Promise<{
  reachable: boolean;
  model: string;
  latency_ms: number | null;
  error?: string;
}> {
  const status = await checkGeminiHealth();
  return {
    reachable: status.gemini === 'live',
    model: status.model,
    latency_ms: status.latency_ms,
    ...(status.gemini_error ? { error: status.gemini_error } : {}),
  };
}
