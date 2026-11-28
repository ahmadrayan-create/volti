import {
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type GenerateContentConfig,
  type GenerateContentResponse,
  type Part,
  type Schema,
} from '@google/genai';

export const GEMINI_REASONING_MODEL = 'gemini-3-flash-preview';
export const GEMINI_TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const GEMINI_TIMEOUT_MS = 15_000;

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | null = null;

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

  const model = params.model ?? GEMINI_REASONING_MODEL;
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

  for (let attempt = 0; attempt < 2; attempt += 1) {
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
        GEMINI_TIMEOUT_MS,
      );

      return {
        response,
        text: (response.text ?? '').trim(),
        latency_ms: Math.max(1, Date.now() - startedAt),
        model,
        retried,
      };
    } catch (err) {
      if (attempt === 0 && isTransientError(err)) {
        retried = true;
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      throw err;
    }
  }

  throw new Error('Gemini API call exhausted retries');
}

export async function probeGeminiReachability(): Promise<{
  reachable: boolean;
  model: string;
  latency_ms: number | null;
  error?: string;
}> {
  if (!isGeminiConfigured()) {
    return {
      reachable: false,
      model: GEMINI_REASONING_MODEL,
      latency_ms: null,
      error: 'GEMINI_API_KEY is not configured in the server environment.',
    };
  }

  try {
    const res = await callGemini({
      model: GEMINI_REASONING_MODEL,
      systemPrompt: 'Reply with only the word OK.',
      userParts: [{ text: 'Health probe: reply OK.' }],
    });
    return {
      reachable: Boolean(res.text || res.response.candidates?.length),
      model: res.model,
      latency_ms: res.latency_ms,
    };
  } catch (err) {
    return {
      reachable: false,
      model: GEMINI_REASONING_MODEL,
      latency_ms: null,
      error: err instanceof Error ? err.message : 'Gemini probe failed',
    };
  }
}
