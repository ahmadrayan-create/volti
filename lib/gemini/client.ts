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
const GEMINI_HEALTH_TIMEOUT_MS = 10_000;
const GEMINI_HEALTH_PRIMARY_TIMEOUT_MS = 4_500;
const GEMINI_HEALTH_CACHE_TTL_MS = 60_000;
const GEMINI_FALLBACK_MODEL = 'gemini-2.5-flash';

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

function isAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('401') ||
    lower.includes('403')
  );
}

function isNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('not found')
  );
}

function isUnavailableOrTimeoutError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('etimedout') ||
    lower.includes('abort')
  );
}

function shouldFallbackModel(err: unknown): boolean {
  if (isAuthError(err)) return false;
  return isNotFoundError(err) || isUnavailableOrTimeoutError(err);
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (
    isAuthError(err) ||
    isNotFoundError(err) ||
    lower.includes('invalid argument') ||
    lower.includes('400')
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
    lower.includes('high demand') ||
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

  let activeModel = params.model ?? AGENT_MODEL;
  const startedAt = Date.now();
  let retried = false;
  let modelFallbackUsed = false;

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

  let transientRetriesRemaining = params.retries ?? 1;
  const timeoutMs = params.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const allowTextFallback = !params.responseModalities?.includes('AUDIO');

  for (;;) {
    try {
      const response = await runWithTimeout(
        (abortSignal) =>
          ai.models.generateContent({
            model: activeModel,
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
        model: activeModel,
        retried,
      };
    } catch (err) {
      if (
        allowTextFallback &&
        !modelFallbackUsed &&
        activeModel !== GEMINI_FALLBACK_MODEL &&
        shouldFallbackModel(err)
      ) {
        modelFallbackUsed = true;
        retried = true;
        activeModel = GEMINI_FALLBACK_MODEL;
        continue;
      }
      if (transientRetriesRemaining > 0 && isTransientError(err)) {
        transientRetriesRemaining -= 1;
        retried = true;
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      throw err;
    }
  }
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

  const ai = getGeminiClient();
  if (!isGeminiConfigured() || !ai) {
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

  const probeStartedAt = Date.now();

  try {
    // callGemini automatically falls back to GEMINI_FALLBACK_MODEL ('gemini-2.5-flash') on 404, 503/UNAVAILABLE, or timeout.
    const res = await callGemini({
      model: AGENT_MODEL,
      userParts: [{ text: '1' }],
      maxOutputTokens: 1,
      timeoutMs: GEMINI_HEALTH_PRIMARY_TIMEOUT_MS,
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
      expiresAt: Date.now() + GEMINI_HEALTH_CACHE_TTL_MS,
      value,
    };
    return value;
  } catch (primaryErr) {
    // If the API key itself is invalid/unauthorized, report fallback immediately.
    if (isAuthError(primaryErr)) {
      const value: GeminiHealthStatus = {
        gemini: 'fallback',
        gemini_error:
          primaryErr instanceof Error ? primaryErr.message : 'Gemini authentication failed',
        model: AGENT_MODEL,
        latency_ms: null,
        checked_at: new Date().toISOString(),
      };
      cachedHealth = {
        key: currentKey,
        expiresAt: Date.now() + GEMINI_HEALTH_CACHE_TTL_MS,
        value,
      };
      return value;
    }

    // Fallback lightweight probe (models.get on gemini-2.5-flash) within the 10s total probe budget
    const remainingBudgetMs = Math.max(
      2_000,
      GEMINI_HEALTH_TIMEOUT_MS - (Date.now() - probeStartedAt),
    );
    try {
      const modelMeta = await runWithTimeout(
        (abortSignal) =>
          ai.models.get({
            model: GEMINI_FALLBACK_MODEL,
            config: { abortSignal },
          }),
        remainingBudgetMs,
      );
      const value: GeminiHealthStatus = {
        gemini: 'live',
        model: modelMeta.name?.replace(/^models\//, '') || GEMINI_FALLBACK_MODEL,
        latency_ms: Math.max(1, Date.now() - probeStartedAt),
        checked_at: new Date().toISOString(),
      };
      cachedHealth = {
        key: currentKey,
        expiresAt: Date.now() + GEMINI_HEALTH_CACHE_TTL_MS,
        value,
      };
      return value;
    } catch (fallbackErr) {
      const errToReport = fallbackErr ?? primaryErr;
      const value: GeminiHealthStatus = {
        gemini: 'fallback',
        gemini_error:
          errToReport instanceof Error ? errToReport.message : 'Gemini probe failed',
        model: AGENT_MODEL,
        latency_ms: null,
        checked_at: new Date().toISOString(),
      };
      cachedHealth = {
        key: currentKey,
        expiresAt: Date.now() + GEMINI_HEALTH_CACHE_TTL_MS,
        value,
      };
      return value;
    }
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
