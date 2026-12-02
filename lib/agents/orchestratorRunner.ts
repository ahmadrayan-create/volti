import {
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import {
  COMMERCIAL_EV_TARIFF_PKR,
  HOST_MAX_TARIFF_PKR,
  HOST_SHARE_RATE,
  NEPRA_NET_BILLING_PKR,
  THERMAL_DERATING_THRESHOLD_C,
} from '../config.js';
import {
  GEMINI_REASONING_MODEL,
  GEMINI_TRANSCRIBE_MODEL,
  GEMINI_TTS_MODEL,
  callGemini,
  isGeminiConfigured,
} from '../gemini/client.js';
import { getVoltiRepository } from '../supabaseClient.js';
import type {
  AgentExecutionLog,
  BatteryChemistry,
  ConnectorType,
  SolarHostWithFeeder,
  UrgencyLevel,
} from '../types.js';
import {
  AGENT_0_SYSTEM_PROMPT,
  logAgentExecutionDeclaration,
  routeToAgentDeclaration,
} from './agent0_orchestrator.js';
import {
  AGENT_1_SYSTEM_PROMPT,
  estimateRemainingRangeDeclaration,
  parseDashboardVisionDeclaration,
  transcribeUrduIntentDeclaration,
} from './agent1_vision_voice.js';
import {
  AGENT_2_SYSTEM_PROMPT,
  calculateNetArbitrageScoreDeclaration,
  checkDiscoFeederScheduleDeclaration,
  queryHostLedgerDeclaration,
  queryNearbySolarHostsDeclaration,
} from './agent2_arbitrage.js';
import {
  runAgent3CompleteSession,
  runAgent3FeederOutage,
  runAgent3HostFault,
  runAgent3LockEscrow,
  runAgent3VerifyPin,
} from './agent3Runner.js';
import type { AgentName } from './types.js';

export interface VisionToolResult {
  soc_pct: number;
  battery_chemistry: BatteryChemistry;
  connector_type: ConnectorType;
  swelling_detected: boolean;
  heat_risk: 'low' | 'moderate' | 'high';
  confidence: number;
  vision_notes: string;
  range_km: number;
  safe_max_amps: number;
  kwh_needed_to_85: number;
}

export interface VoiceToolResult {
  origin_zone: string;
  destination_zone: string;
  urgency_phrase: string;
  urgency_level: UrgencyLevel;
  language_detected: 'urdu' | 'roman_urdu' | 'english';
  raw_urdu_transcript: string;
}

export interface RankedSolarHostItem {
  host_id: string;
  host_name: string;
  zone_area: string;
  city: string;
  lat: number;
  lng: number;
  inverter_type: 'hybrid_storage' | 'grid_tied';
  connector_type: ConnectorType;
  solar_surplus_kw: number;
  battery_backup_kwh: number;
  price_per_kwh_pkr: number;
  max_safe_amps: number;
  earthing_verified: boolean;
  is_available: boolean;
  feeder_code: string;
  feeder_status: string;
  outage_risk_flag: boolean;
  detour_km: number;
  net_arbitrage_score: number;
  rider_savings_pkr: number;
  host_premium_pct: number;
  exclusion_reason?: string;
}

export interface ArbitrageRouteResult {
  selected_host_id: string;
  ranked_hosts: RankedSolarHostItem[];
  excluded_hosts: RankedSolarHostItem[];
  widened_search_radius: boolean;
  search_notice: string | null;
  agent_reasoning: string;
}

export interface UrduBriefResult {
  language: 'en' | 'ur' | 'roman';
  urdu_text: string;
  roman_urdu_text: string;
  audio_base64: string | null;
  mime_type: string;
  has_audio: boolean;
  transcript_present: boolean;
}

export interface HostLedgerQueryResult {
  host_id: string;
  host_name: string;
  question: string;
  answer_text: string;
  supporting_numbers: {
    volti_earnings_pkr: number;
    nepra_equivalent_pkr: number;
    delta_pkr: number;
    sessions_counted: number;
    total_kwh_sold: number;
  };
}

const NEPRA_BUYBACK_PKR = NEPRA_NET_BILLING_PKR;
const GRID_PEAK_EV_RATE_PKR = COMMERCIAL_EV_TARIFF_PKR;

function stripDataUrlPrefix(b64: string): { mimeType: string; data: string } {
  const match = b64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: b64 };
}

function parseJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function runGeminiToolLoop(params: {
  systemPrompt: string;
  initialParts: Part[];
  tools: FunctionDeclaration[];
  executeTool: (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<Record<string, unknown>>;
  maxTurns?: number;
}): Promise<{
  text: string;
  gemini_latency_ms: number;
  tool_calls_executed: string[];
  model: string;
}> {
  const contents: Content[] = [{ role: 'user', parts: params.initialParts }];
  const maxTurns = params.maxTurns ?? 5;
  const toolCallsExecuted: string[] = [];
  let totalLatencyMs = 0;

  let res = await callGemini({
    model: GEMINI_REASONING_MODEL,
    systemPrompt: params.systemPrompt,
    userParts: contents,
    tools: params.tools,
  });
  totalLatencyMs += res.latency_ms;

  for (let turn = 0; turn < maxTurns; turn += 1) {
    const calls = res.response.functionCalls;
    if (!calls || calls.length === 0) {
      break;
    }

    const modelContent = res.response.candidates?.[0]?.content;
    if (modelContent) {
      contents.push(modelContent);
    }

    const responseParts: Part[] = [];
    for (const fc of calls) {
      const toolName = fc.name ?? 'unknown_tool';
      toolCallsExecuted.push(toolName);
      const args = (fc.args ?? {}) as Record<string, unknown>;
      const toolOutput = await params.executeTool(toolName, args);
      responseParts.push({
        functionResponse: {
          id: fc.id,
          name: toolName,
          response: toolOutput,
        },
      });
    }

    contents.push({ role: 'user', parts: responseParts });

    res = await callGemini({
      model: GEMINI_REASONING_MODEL,
      systemPrompt: params.systemPrompt,
      userParts: contents,
      tools: params.tools,
    });
    totalLatencyMs += res.latency_ms;
  }

  return {
    text: res.text,
    gemini_latency_ms: Math.max(1, totalLatencyMs),
    tool_calls_executed: toolCallsExecuted,
    model: res.model,
  };
}

function estimateRangeFromSoc(
  socPct: number,
  vehicleModel: string,
  ambientTempC: number,
  swelling: boolean,
): { range_km: number; safe_max_amps: number; kwh_needed_to_85: number } {
  const packKwh =
    vehicleModel === 'Compact EV'
      ? 14.0
      : vehicleModel === 'E-Rickshaw-Loader'
        ? 4.8
        : 2.2;
  const fullRangeKm =
    vehicleModel === 'Compact EV'
      ? 140
      : vehicleModel === 'E-Rickshaw-Loader'
        ? 85
        : 65;

  const heatPenalty = ambientTempC >= 45 ? 0.86 : ambientTempC >= 40 ? 0.93 : 1;
  const range_km = Number(((socPct / 100) * fullRangeKm * heatPenalty).toFixed(1));
  const safe_max_amps = swelling ? 6 : ambientTempC >= THERMAL_DERATING_THRESHOLD_C ? 9 : 15;
  const targetSoc = Math.max(socPct, 85);
  const kwh_needed_to_85 = Number(
    Math.max(0.35, ((targetSoc - socPct) / 100) * packKwh).toFixed(2),
  );
  return { range_km, safe_max_amps, kwh_needed_to_85 };
}

export async function runAgent0Init(payload: {
  vehicle_model?: string;
  origin_zone?: string;
}): Promise<{
  result: { ok: boolean; pipeline_id: string; gemini_mode: 'live' | 'fallback' };
  logs: AgentExecutionLog[];
}> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const pipelineId = crypto.randomUUID();
  const vehicleModel = payload.vehicle_model ?? 'E-Bike';
  const originZone = payload.origin_zone ?? 'Multan';

  let geminiLive = false;
  let geminiLatencyMs: number | null = null;
  let toolCallsExecuted: string[] = [];
  let reasoningSummary = `Initialized VOLTI 4-agent dispatch graph (${vehicleModel}) near ${originZone}. Routing to Agent 1 for multimodal dashboard + Urdu intake.`;

  if (isGeminiConfigured()) {
    try {
      const loop = await runGeminiToolLoop({
        systemPrompt: `${AGENT_0_SYSTEM_PROMPT} Call route_to_agent with agent_name='agent_1_vision_voice' and return a concise 1-sentence JSON object {"summary":"..."}.`,
        initialParts: [
          {
            text: `New rider dispatch request: vehicle=${vehicleModel}, origin_hint=${originZone}, pipeline_id=${pipelineId}. Route to agent_1_vision_voice.`,
          },
        ],
        tools: [routeToAgentDeclaration, logAgentExecutionDeclaration],
        executeTool: async (toolName, args) => {
          if (toolName === 'route_to_agent') {
            return {
              routed: true,
              pipeline_id: pipelineId,
              target_agent: args.agent_name ?? 'agent_1_vision_voice',
            };
          }
          return { logged: true, pipeline_id: pipelineId };
        },
        maxTurns: 2,
      });
      geminiLive = true;
      geminiLatencyMs = loop.gemini_latency_ms;
      toolCallsExecuted = loop.tool_calls_executed;
      const parsed = parseJsonObject(loop.text);
      if (typeof parsed?.summary === 'string' && parsed.summary.trim()) {
        reasoningSummary = parsed.summary.trim();
      }
    } catch {
      geminiLive = false;
    }
  }

  const latency_ms = geminiLatencyMs ?? Math.max(1, Date.now() - t0);

  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_0_orchestrator',
    step_order: 0,
    tool_called: 'route_to_agent',
    input_summary: `vehicle=${vehicleModel}, origin=${originZone}`,
    reasoning_summary: reasoningSummary,
    decision_output: {
      pipeline_id: pipelineId,
      target_agent: 'agent_1_vision_voice',
      vehicle_model: vehicleModel,
      gemini_live: geminiLive,
      gemini_mode: geminiLive ? 'live' : 'fallback',
      model: geminiLive ? GEMINI_REASONING_MODEL : 'deterministic_fallback',
      tool_calls_executed: toolCallsExecuted,
    },
    latency_ms,
  });

  return {
    result: {
      ok: true,
      pipeline_id: pipelineId,
      gemini_mode: geminiLive ? 'live' : 'fallback',
    },
    logs: [log],
  };
}

export async function runAgent1Vision(payload: {
  image_base64: string;
  mime_type?: string;
  vehicle_model?: string;
  ambient_temp_c?: number;
}): Promise<{ result: VisionToolResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const vehicleModel = payload.vehicle_model ?? 'E-Bike';
  const ambientTempC = Number(payload.ambient_temp_c ?? 46);
  const { mimeType, data } = stripDataUrlPrefix(payload.image_base64 || '');

  let parsed: {
    soc_pct: number;
    battery_chemistry: BatteryChemistry;
    connector_type: ConnectorType;
    swelling_detected: boolean;
    heat_risk: 'low' | 'moderate' | 'high';
    confidence: number;
    vision_notes: string;
  };
  let geminiLive = false;
  let geminiLatencyMs: number | null = null;
  let toolCallsExecuted: string[] = [];

  if (isGeminiConfigured() && data.length > 100) {
    try {
      const loop = await runGeminiToolLoop({
        systemPrompt: `${AGENT_1_SYSTEM_PROMPT}
You have tools parse_dashboard_vision and estimate_remaining_range.
1. Inspect the attached inline dashboard/battery image directly.
2. Call estimate_remaining_range with your detected soc_pct, battery_chemistry, and vehicle_model.
3. Return ONLY raw JSON (no markdown fences) with keys:
{ "soc_pct": number, "battery_chemistry": "lithium_ion"|"lead_acid"|"lfp", "connector_type": "3pin_15a"|"type2", "swelling_detected": boolean, "heat_risk": "low"|"moderate"|"high", "confidence": number, "vision_notes": string }.
If the photo is blurry, unreadable, or shows no battery gauge, set confidence below 0.45.`,
        initialParts: [
          {
            inlineData: {
              mimeType: payload.mime_type || mimeType,
              data,
            },
          },
          {
            text: `Inspect this Pakistani EV (${vehicleModel}) dashboard or battery pack photo under ${ambientTempC}°C ambient heat. Call estimate_remaining_range once you read SoC and chemistry, then return the final JSON object.`,
          },
        ],
        tools: [parseDashboardVisionDeclaration, estimateRemainingRangeDeclaration],
        executeTool: async (toolName, args) => {
          if (toolName === 'parse_dashboard_vision') {
            return {
              status: 'inline_image_provided',
              vehicle_model: vehicleModel,
              ambient_temp_c: ambientTempC,
            };
          }
          if (toolName === 'estimate_remaining_range') {
            const socArg = Math.max(
              1,
              Math.min(100, Math.round(Number(args.soc_pct ?? 18))),
            );
            const est = estimateRangeFromSoc(
              socArg,
              String(args.vehicle_model ?? vehicleModel),
              ambientTempC,
              false,
            );
            return { ...est };
          }
          return { ok: true };
        },
        maxTurns: 3,
      });

      let raw = parseJsonObject(loop.text);
      if (!raw) {
        // Structured JSON normalization pass if the model returned prose after tool calls
        const norm = await callGemini({
          model: GEMINI_REASONING_MODEL,
          systemPrompt: 'Extract the EV vision triage JSON cleanly.',
          userParts: [
            {
              inlineData: {
                mimeType: payload.mime_type || mimeType,
                data,
              },
            },
            {
              text: `Summarize the triage reading for ${vehicleModel} at ${ambientTempC}°C based on: ${loop.text}`,
            },
          ],
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              soc_pct: { type: Type.NUMBER },
              battery_chemistry: { type: Type.STRING },
              connector_type: { type: Type.STRING },
              swelling_detected: { type: Type.BOOLEAN },
              heat_risk: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
              vision_notes: { type: Type.STRING },
            },
            required: [
              'soc_pct',
              'battery_chemistry',
              'connector_type',
              'swelling_detected',
              'heat_risk',
              'confidence',
              'vision_notes',
            ],
          },
        });
        raw = parseJsonObject(norm.text);
        loop.gemini_latency_ms += norm.latency_ms;
      }

      if (raw) {
        const chemRaw = String(raw.battery_chemistry ?? '');
        const battery_chemistry: BatteryChemistry =
          chemRaw === 'lead_acid' || chemRaw === 'lfp' ? chemRaw : 'lithium_ion';
        const connRaw = String(raw.connector_type ?? '');
        const connector_type: ConnectorType =
          connRaw === 'type2' || vehicleModel === 'Compact EV'
            ? 'type2'
            : '3pin_15a';
        const heatRaw = String(raw.heat_risk ?? '');
        const heat_risk: 'low' | 'moderate' | 'high' =
          heatRaw === 'low' || heatRaw === 'moderate' ? heatRaw : 'high';

        parsed = {
          soc_pct: Math.max(1, Math.min(100, Math.round(Number(raw.soc_pct ?? 18)))),
          battery_chemistry,
          connector_type,
          swelling_detected: Boolean(raw.swelling_detected),
          heat_risk,
          confidence: Math.max(0, Math.min(1, Number(raw.confidence ?? 0.9))),
          vision_notes: String(
            raw.vision_notes ??
              `Dashboard inspected at ${ambientTempC}°C ambient temperature.`,
          ),
        };
        geminiLive = true;
        geminiLatencyMs = loop.gemini_latency_ms;
        toolCallsExecuted = loop.tool_calls_executed;
      } else {
        parsed = deterministicVisionFallback(vehicleModel, ambientTempC);
      }
    } catch {
      parsed = deterministicVisionFallback(vehicleModel, ambientTempC);
    }
  } else {
    parsed = deterministicVisionFallback(vehicleModel, ambientTempC);
  }

  const metrics = estimateRangeFromSoc(
    parsed.soc_pct,
    vehicleModel,
    ambientTempC,
    parsed.swelling_detected,
  );
  const result: VisionToolResult = {
    ...parsed,
    ...metrics,
  };

  const latency_ms = geminiLatencyMs ?? Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_1_vision_voice',
    step_order: 1,
    tool_called: 'parse_dashboard_vision',
    input_summary: `vehicle=${vehicleModel}, ambient=${ambientTempC}C, image_bytes=${data.length}`,
    reasoning_summary: `Detected ${result.soc_pct}% SoC (${result.battery_chemistry}, ${result.range_km} km est. range) with ${Math.round(result.confidence * 100)}% confidence; safe cap ${result.safe_max_amps}A at ${ambientTempC}°C.`,
    decision_output: {
      ...result,
      gemini_live: geminiLive,
      gemini_mode: geminiLive ? 'live' : 'fallback',
      model: geminiLive ? GEMINI_REASONING_MODEL : 'deterministic_fallback',
      tool_calls_executed: toolCallsExecuted,
    },
    latency_ms,
  });

  return { result, logs: [log] };
}

function deterministicVisionFallback(
  vehicleModel: string,
  ambientTempC: number,
): Omit<VisionToolResult, 'range_km' | 'safe_max_amps' | 'kwh_needed_to_85'> {
  if (vehicleModel === 'E-Rickshaw-Loader') {
    return {
      soc_pct: 34,
      battery_chemistry: 'lead_acid',
      connector_type: '3pin_15a',
      swelling_detected: false,
      heat_risk: ambientTempC >= 44 ? 'high' : 'moderate',
      confidence: 0.92,
      vision_notes: `34% cargo E-Loader dashboard read under ${ambientTempC}°C heat; thermal amp cap enforced.`,
    };
  }
  if (vehicleModel === 'Compact EV') {
    return {
      soc_pct: 22,
      battery_chemistry: 'lfp',
      connector_type: 'type2',
      swelling_detected: false,
      heat_risk: ambientTempC >= 44 ? 'high' : 'moderate',
      confidence: 0.91,
      vision_notes: `Compact EV Type-2 pack at 22% SoC.`,
    };
  }
  return {
    soc_pct: 16,
    battery_chemistry: 'lithium_ion',
    connector_type: '3pin_15a',
    swelling_detected: false,
    heat_risk: ambientTempC >= 44 ? 'high' : 'moderate',
    confidence: 0.94,
    vision_notes: `Critical 16% E-Bike LCD readout under bright Multan sun.`,
  };
}

export async function runAgent1Voice(payload: {
  audio_or_text?: string;
  audio_base64?: string;
  audio_mime_type?: string;
  detected_soc_pct?: number;
}): Promise<{ result: VoiceToolResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();

  let transcript = (payload.audio_or_text ?? '').trim();
  let geminiLive = false;
  let geminiLatencyMs = 0;
  let toolCallsExecuted: string[] = [];

  if (
    isGeminiConfigured() &&
    payload.audio_base64 &&
    payload.audio_base64.length > 100
  ) {
    try {
      const { mimeType, data } = stripDataUrlPrefix(payload.audio_base64);
      const txResp = await callGemini({
        model: GEMINI_TRANSCRIBE_MODEL,
        userParts: [
          {
            inlineData: {
              mimeType: payload.audio_mime_type || mimeType || 'audio/webm',
              data,
            },
          },
          {
            text: 'Transcribe this Pakistani EV rider voice clip accurately in Urdu or Roman Urdu.',
          },
        ],
      });
      geminiLatencyMs += txResp.latency_ms;
      if (txResp.text) {
        transcript = txResp.text;
        geminiLive = true;
      }
    } catch {
      // Fall back to text input or preset below
    }
  }

  if (!transcript) {
    transcript =
      'Air University Multan se Bosan Road jana hai, battery 16% reh gayi hai';
  }

  let parsed: VoiceToolResult | null = null;
  if (isGeminiConfigured()) {
    try {
      const loop = await runGeminiToolLoop({
        systemPrompt: `${AGENT_1_SYSTEM_PROMPT}
Call transcribe_urdu_intent with the rider's transcript, then return ONLY raw JSON (no markdown fences) matching:
{ "origin_zone": string, "destination_zone": string, "urgency_phrase": string, "urgency_level": "low"|"medium"|"critical", "language_detected": "urdu"|"roman_urdu"|"english" }.`,
        initialParts: [
          {
            text: `Parse this EV rider request (Urdu, Roman Urdu, or English): "${transcript}". Detected SoC: ${payload.detected_soc_pct ?? 'unknown'}%. Known zones include Air University Multan, Gate 2, Bosan Road, Gulgasht, Buch Villas, Multan Cantt, DHA Phase 5, F-10 Markaz.`,
          },
        ],
        tools: [transcribeUrduIntentDeclaration],
        executeTool: async (_name, args) => {
          const fallback = deterministicVoiceFallback(
            String(args.audio_or_text ?? transcript),
            payload.detected_soc_pct,
          );
          return { ...fallback };
        },
        maxTurns: 2,
      });

      geminiLatencyMs += loop.gemini_latency_ms;
      toolCallsExecuted = loop.tool_calls_executed;
      const raw = parseJsonObject(loop.text);
      if (raw) {
        const urgRaw = String(raw.urgency_level ?? '');
        const urgency_level: UrgencyLevel =
          urgRaw === 'low' || urgRaw === 'medium' ? urgRaw : 'critical';
        const langRaw = String(raw.language_detected ?? '');
        const language_detected: VoiceToolResult['language_detected'] =
          langRaw === 'urdu' || langRaw === 'english' ? langRaw : 'roman_urdu';

        parsed = {
          origin_zone: String(raw.origin_zone || 'Air University Multan'),
          destination_zone: String(raw.destination_zone || 'Bosan Road'),
          urgency_phrase: String(raw.urgency_phrase || 'Battery critically low'),
          urgency_level,
          language_detected,
          raw_urdu_transcript: transcript,
        };
        geminiLive = true;
      }
    } catch {
      parsed = null;
    }
  }

  if (!parsed) {
    parsed = deterministicVoiceFallback(transcript, payload.detected_soc_pct);
  }

  const latency_ms = geminiLive
    ? Math.max(1, geminiLatencyMs)
    : Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_1_vision_voice',
    step_order: 1,
    tool_called: 'transcribe_urdu_intent',
    input_summary: `transcript="${transcript.slice(0, 120)}"`,
    reasoning_summary: `Parsed ${parsed.language_detected} route intent: ${parsed.origin_zone} → ${parsed.destination_zone} (${parsed.urgency_level} urgency).`,
    decision_output: {
      ...parsed,
      gemini_live: geminiLive,
      gemini_mode: geminiLive ? 'live' : 'fallback',
      model: geminiLive ? GEMINI_REASONING_MODEL : 'deterministic_fallback',
      tool_calls_executed: toolCallsExecuted,
    },
    latency_ms,
  });

  return { result: parsed, logs: [log] };
}

export async function runAgent1Triage(payload: {
  image_base64?: string;
  mime_type?: string;
  audio_or_text?: string;
  audio_base64?: string;
  audio_mime_type?: string;
  vehicle_model?: string;
  ambient_temp_c?: number;
}): Promise<{
  result: { vision: VisionToolResult; voice: VoiceToolResult };
  logs: AgentExecutionLog[];
}> {
  const visionOut = await runAgent1Vision({
    image_base64: payload.image_base64 ?? '',
    mime_type: payload.mime_type,
    vehicle_model: payload.vehicle_model,
    ambient_temp_c: payload.ambient_temp_c,
  });
  const voiceOut = await runAgent1Voice({
    audio_or_text: payload.audio_or_text,
    audio_base64: payload.audio_base64,
    audio_mime_type: payload.audio_mime_type,
    detected_soc_pct: visionOut.result.soc_pct,
  });
  return {
    result: {
      vision: visionOut.result,
      voice: voiceOut.result,
    },
    logs: [...visionOut.logs, ...voiceOut.logs],
  };
}

function deterministicVoiceFallback(
  transcript: string,
  soc?: number,
): VoiceToolResult {
  const lower = transcript.toLowerCase();
  const origin_zone = lower.includes('gulgasht')
    ? 'Gulgasht'
    : lower.includes('buch')
      ? 'Buch Villas'
      : lower.includes('lahore') || lower.includes('dha')
        ? 'DHA Phase 5'
        : lower.includes('islamabad') || lower.includes('f-10')
          ? 'F-10 Markaz'
          : 'Air University Multan';
  const destination_zone = lower.includes('bosan')
    ? 'Bosan Road'
    : lower.includes('gulgasht')
      ? 'Gulgasht'
      : 'Gate 2';
  const hasUrduScript = /[\u0600-\u06FF]/.test(transcript);
  return {
    origin_zone,
    destination_zone,
    urgency_phrase:
      lower.includes('load-shedding') || lower.includes('khatra')
        ? 'Needs load-shedding-immune hybrid solar host'
        : 'Immediate top-up required before discharge',
    urgency_level:
      (soc ?? 18) <= 22 || lower.includes('16%') || lower.includes('critical')
        ? 'critical'
        : 'medium',
    language_detected: hasUrduScript ? 'urdu' : 'roman_urdu',
    raw_urdu_transcript: transcript,
  };
}

function computeMockDetourKm(originZone: string, host: SolarHostWithFeeder): number {
  const originLower = originZone.toLowerCase();
  const zoneLower = host.zone_area.toLowerCase();
  if (originLower.includes(zoneLower) || zoneLower.includes(originLower)) {
    return 0.6;
  }
  if (host.city !== 'Multan' && !originLower.includes(host.city.toLowerCase())) {
    return 280.0;
  }
  const idxBoost =
    zoneLower.includes('gate 2') || zoneLower.includes('bosan')
      ? 1.4
      : zoneLower.includes('gulgasht')
        ? 3.2
        : 5.1;
  return idxBoost;
}

export async function runAgent2Arbitrage(payload: {
  triage_profile?: {
    origin_zone?: string;
    destination_zone?: string;
    detected_soc_pct?: number;
    urgency_level?: string;
  };
  connector_type?: ConnectorType;
  current_timestamp?: string;
  ambient_temp_c?: number;
}): Promise<{ result: ArbitrageRouteResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const [hosts, feeders] = await Promise.all([
    repo.listSolarHosts(),
    repo.listFeeders(),
  ]);
  const originZone = payload.triage_profile?.origin_zone ?? 'Air University Multan';
  const connectorType = payload.connector_type ?? '3pin_15a';
  const kwhEst = 2.0;

  const isLocalMultanSearch =
    !originZone.toLowerCase().includes('lahore') &&
    !originZone.toLowerCase().includes('islamabad');

  const evaluateHost = (host: SolarHostWithFeeder): RankedSolarHostItem => {
    const feederStatus = host.feeder?.current_status ?? 'online';
    const hasImminentOutage =
      feederStatus === 'scheduled_outage' ||
      Boolean(
        host.feeder?.outage_window_start &&
          host.inverter_type === 'grid_tied',
      );
    const detour_km = computeMockDetourKm(originZone, host);
    const rider_savings_pkr = Number(
      Math.max(0, (GRID_PEAK_EV_RATE_PKR - host.price_per_kwh_pkr) * kwhEst).toFixed(1),
    );
    const host_premium_pct = Math.round(
      ((host.price_per_kwh_pkr - NEPRA_BUYBACK_PKR) / NEPRA_BUYBACK_PKR) * 100,
    );

    let exclusion_reason: string | undefined;
    if (!host.is_available) {
      exclusion_reason = 'Host socket paused by owner';
    } else if (!host.earthing_verified) {
      exclusion_reason = 'Failed earthing/breaker safety verification';
    } else if (feederStatus === 'scheduled_outage' && host.inverter_type === 'grid_tied') {
      exclusion_reason = `Feeder ${host.feeder_code} in active load-shedding outage (grid-tied inverter drops to 0W)`;
    } else if (hasImminentOutage && host.inverter_type === 'grid_tied') {
      exclusion_reason = `Imminent load-shedding on ${host.feeder_code} — grid-tied host unsafe for mid-charge continuity`;
    } else if (host.connector_type !== connectorType && connectorType === 'type2') {
      exclusion_reason = 'Requires Type-2 AC wallbox connector';
    }

    const hybridBonus = host.inverter_type === 'hybrid_storage' ? 28 : 0;
    const feederPenalty =
      feederStatus === 'voltage_sag'
        ? 12
        : feederStatus === 'scheduled_outage'
          ? 22
          : 0;
    const priceComponent = Math.max(0, HOST_MAX_TARIFF_PKR - host.price_per_kwh_pkr);
    const detourPenalty = detour_km * 3.2;
    const net_arbitrage_score = Number(
      Math.max(
        5,
        Math.min(
          99,
          52 + hybridBonus + priceComponent - detourPenalty - feederPenalty,
        ),
      ).toFixed(1),
    );

    return {
      host_id: host.id,
      host_name: host.host_name,
      zone_area: host.zone_area,
      city: host.city,
      lat: host.lat,
      lng: host.lng,
      inverter_type: host.inverter_type,
      connector_type: host.connector_type,
      solar_surplus_kw: host.solar_surplus_kw,
      battery_backup_kwh: host.battery_backup_kwh,
      price_per_kwh_pkr: host.price_per_kwh_pkr,
      max_safe_amps: host.max_safe_amps,
      earthing_verified: host.earthing_verified,
      is_available: host.is_available,
      feeder_code: host.feeder_code,
      feeder_status: feederStatus,
      outage_risk_flag: hasImminentOutage,
      detour_km,
      net_arbitrage_score,
      rider_savings_pkr,
      host_premium_pct,
      exclusion_reason,
    };
  };

  // Run server-verified baseline evaluation
  const nearbyRaw = isLocalMultanSearch
    ? hosts.filter((h) => h.city === 'Multan')
    : hosts;
  const evaluatedNearby = nearbyRaw.map(evaluateHost);
  let eligible = evaluatedNearby
    .filter((h) => !h.exclusion_reason)
    .sort((a, b) => b.net_arbitrage_score - a.net_arbitrage_score);
  let excluded = evaluatedNearby.filter((h) => Boolean(h.exclusion_reason));

  let widened_search_radius = false;
  let search_notice: string | null = null;

  if (eligible.length === 0) {
    widened_search_radius = true;
    search_notice = 'No outage-free host found nearby — widening search radius';
    const allEvaluated = hosts.map(evaluateHost);
    eligible = allEvaluated
      .filter((h) => h.earthing_verified && h.is_available)
      .sort((a, b) => b.net_arbitrage_score - a.net_arbitrage_score);
    excluded = allEvaluated.filter((h) => !h.earthing_verified || !h.is_available);
  }

  let winner = eligible[0] ?? excluded[0];
  let agent_reasoning = widened_search_radius
    ? `All nearby Multan grid-tied feeders showed active or imminent load-shedding. Agent 2 widened search radius and selected ${winner?.host_name} (${winner?.feeder_code}) at Rs ${winner?.price_per_kwh_pkr}/kWh.`
    : `Agent 2 ruled out ${excluded.length} unsafe/outage-risk hosts and ranked ${winner?.host_name} #1 (hybrid storage immune to ${winner?.feeder_code} shedding, Rs ${winner?.price_per_kwh_pkr}/kWh vs Rs ${GRID_PEAK_EV_RATE_PKR} EV tariff, +${winner?.host_premium_pct}% above NEPRA Rs ${NEPRA_BUYBACK_PKR}).`;

  let geminiLive = false;
  let geminiLatencyMs: number | null = null;
  let toolCallsExecuted: string[] = [];

  if (isGeminiConfigured()) {
    try {
      const loop = await runGeminiToolLoop({
        systemPrompt: `${AGENT_2_SYSTEM_PROMPT}
You MUST use the provided function tools to query Supabase/store before selecting a host:
1. Call query_nearby_solar_hosts(zone, vehicle_connector_type).
2. Call check_disco_feeder_schedule(feeder_code) on candidate feeders.
3. Call calculate_net_arbitrage_score(host, rider_profile) on top candidates.
4. Then output ONLY raw JSON (no markdown fences):
{ "ranked_hosts": [{ "host_id": string, "score": number, "reason": string }], "selected_host_id": string, "agent_reasoning": string }.`,
        initialParts: [
          {
            text: `Rider triage profile: origin_zone="${originZone}", destination_zone="${payload.triage_profile?.destination_zone ?? 'Bosan Road'}", detected_soc_pct=${payload.triage_profile?.detected_soc_pct ?? 18}, urgency_level="${payload.triage_profile?.urgency_level ?? 'critical'}", connector_type="${connectorType}", ambient_temp_c=${payload.ambient_temp_c ?? 46}.`,
          },
        ],
        tools: [
          queryNearbySolarHostsDeclaration,
          checkDiscoFeederScheduleDeclaration,
          calculateNetArbitrageScoreDeclaration,
        ],
        executeTool: async (toolName, args) => {
          if (toolName === 'query_nearby_solar_hosts') {
            const liveHosts = await repo.listSolarHosts();
            const zoneQ = String(args.zone ?? originZone).toLowerCase();
            const connQ = String(args.vehicle_connector_type ?? connectorType);
            const filtered = liveHosts.filter((h) =>
              connQ === 'type2' ? h.connector_type === 'type2' : true,
            );
            const localFirst = filtered.filter((h) =>
              zoneQ.includes('lahore')
                ? h.city === 'Lahore'
                : zoneQ.includes('islamabad')
                  ? h.city === 'Islamabad'
                  : h.city === 'Multan',
            );
            return {
              hosts: (localFirst.length > 0 ? localFirst : filtered).map((h) => ({
                id: h.id,
                host_name: h.host_name,
                zone_area: h.zone_area,
                city: h.city,
                inverter_type: h.inverter_type,
                connector_type: h.connector_type,
                price_per_kwh_pkr: h.price_per_kwh_pkr,
                solar_surplus_kw: h.solar_surplus_kw,
                earthing_verified: h.earthing_verified,
                is_available: h.is_available,
                feeder_code: h.feeder_code,
              })),
            };
          }
          if (toolName === 'check_disco_feeder_schedule') {
            const liveFeeders = await repo.listFeeders();
            const code = String(args.feeder_code ?? '');
            const found = liveFeeders.find((f) => f.feeder_code === code);
            return found
              ? { ...found }
              : {
                  feeder_code: code,
                  available_feeders: feeders.map((f) => ({
                    feeder_code: f.feeder_code,
                    current_status: f.current_status,
                    outage_window_start: f.outage_window_start,
                  })),
                };
          }
          if (toolName === 'calculate_net_arbitrage_score') {
            const hostArg = (args.host ?? {}) as Record<string, unknown>;
            const matched = hosts.find((h) => h.id === String(hostArg.id ?? ''));
            if (!matched) {
              return { error: 'Host ID not found' };
            }
            const scored = evaluateHost(matched);
            return { ...scored };
          }
          return { ok: true };
        },
        maxTurns: 6,
      });

      const parsed = parseJsonObject(loop.text);
      geminiLive = true;
      geminiLatencyMs = loop.gemini_latency_ms;
      toolCallsExecuted = loop.tool_calls_executed;

      if (parsed) {
        const modelSelectedId =
          typeof parsed.selected_host_id === 'string'
            ? parsed.selected_host_id
            : null;
        const matchedEligible = modelSelectedId
          ? eligible.find((h) => h.host_id === modelSelectedId)
          : null;
        if (matchedEligible) {
          winner = matchedEligible;
          // Reorder eligible so the Gemini-selected eligible host leads
          eligible = [
            matchedEligible,
            ...eligible.filter((h) => h.host_id !== matchedEligible.host_id),
          ];
        }
        if (
          typeof parsed.agent_reasoning === 'string' &&
          parsed.agent_reasoning.trim()
        ) {
          agent_reasoning = parsed.agent_reasoning.trim();
        }
      }
    } catch {
      geminiLive = false;
    }
  }

  const result: ArbitrageRouteResult = {
    selected_host_id: winner?.host_id ?? hosts[0]?.id ?? '',
    ranked_hosts: eligible,
    excluded_hosts: excluded,
    widened_search_radius,
    search_notice,
    agent_reasoning,
  };

  const latency_ms = geminiLatencyMs ?? Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_2_arbitrage',
    step_order: 2,
    tool_called: 'calculate_net_arbitrage_score',
    input_summary: `origin=${originZone}, connector=${connectorType}`,
    reasoning_summary: agent_reasoning,
    decision_output: {
      selected_host_id: result.selected_host_id,
      widened_search_radius,
      eligible_count: eligible.length,
      excluded_count: excluded.length,
      gemini_live: geminiLive,
      gemini_mode: geminiLive ? 'live' : 'fallback',
      model: geminiLive ? GEMINI_REASONING_MODEL : 'deterministic_fallback',
      tool_calls_executed: toolCallsExecuted,
    },
    latency_ms,
  });

  return { result, logs: [log] };
}

export async function runAgent2HostLedgerQuery(payload: {
  host_id: string;
  natural_language_question: string;
}): Promise<{ result: HostLedgerQueryResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();

  const computeLedgerForHost = async (targetHostId: string) => {
    const [hosts, sessions] = await Promise.all([
      repo.listSolarHosts(),
      repo.listEscrowSessions(),
    ]);
    const host = hosts.find((h) => h.id === targetHostId) ?? hosts[0];
    if (!host) {
      throw new Error('Solar host not found for ledger query');
    }

    const hostSessions = sessions.filter(
      (s) =>
        s.host_id === host.id &&
        (s.status === 'completed' || s.status === 'rerouted'),
    );

    const totalKwh = hostSessions.reduce(
      (acc, s) =>
        acc +
        (s.delivered_kwh > 0
          ? s.delivered_kwh
          : s.status === 'completed'
            ? s.allocated_kwh
            : 0),
      0,
    );
    const voltiEarnings = hostSessions.reduce((acc, s) => {
      const kwh =
        s.delivered_kwh > 0
          ? s.delivered_kwh
          : s.status === 'completed'
            ? s.allocated_kwh
            : 0;
      return acc + kwh * (s.rate_pkr || host.price_per_kwh_pkr) * HOST_SHARE_RATE;
    }, 0);
    const nepraEquivalent = totalKwh * NEPRA_BUYBACK_PKR;
    const deltaPkr = Math.max(0, voltiEarnings - nepraEquivalent);

    return {
      host,
      supporting_numbers: {
        volti_earnings_pkr: Number(voltiEarnings.toFixed(2)),
        nepra_equivalent_pkr: Number(nepraEquivalent.toFixed(2)),
        delta_pkr: Number(deltaPkr.toFixed(2)),
        sessions_counted: hostSessions.length,
        total_kwh_sold: Number(totalKwh.toFixed(2)),
      },
    };
  };

  const baseline = await computeLedgerForHost(payload.host_id);
  const { host, supporting_numbers } = baseline;

  let answerText = `${host.host_name} earned Rs ${supporting_numbers.volti_earnings_pkr.toFixed(2)} across ${supporting_numbers.sessions_counted} settled EV sessions (${supporting_numbers.total_kwh_sold.toFixed(2)} kWh delivered). Selling that same solar energy back to the DISCO at NEPRA's Rs ${NEPRA_BUYBACK_PKR}/kWh rate would yield only Rs ${supporting_numbers.nepra_equivalent_pkr.toFixed(2)} — an extra +Rs ${supporting_numbers.delta_pkr.toFixed(2)} net arbitrage profit.`;

  let geminiLive = false;
  let geminiLatencyMs: number | null = null;
  let toolCallsExecuted: string[] = [];

  if (isGeminiConfigured()) {
    try {
      const loop = await runGeminiToolLoop({
        systemPrompt:
          'You are VOLTI Agent 2 Solar Host Ledger Assistant. Call query_host_ledger to fetch live Supabase earnings data, then answer the homeowner concisely in the exact language/script of their question (English, Roman Urdu, or Urdu script).',
        initialParts: [
          {
            text: `Host ID: ${host.id}. Homeowner question: "${payload.natural_language_question}".`,
          },
        ],
        tools: [queryHostLedgerDeclaration],
        executeTool: async (_name, args) => {
          const data = await computeLedgerForHost(
            String(args.host_id ?? host.id),
          );
          return {
            host_name: data.host.host_name,
            ...data.supporting_numbers,
            nepra_rate_pkr: NEPRA_BUYBACK_PKR,
          };
        },
        maxTurns: 2,
      });
      geminiLive = true;
      geminiLatencyMs = loop.gemini_latency_ms;
      toolCallsExecuted = loop.tool_calls_executed;
      if (loop.text) {
        answerText = loop.text;
      }
    } catch {
      geminiLive = false;
    }
  }

  const result: HostLedgerQueryResult = {
    host_id: host.id,
    host_name: host.host_name,
    question: payload.natural_language_question,
    answer_text: answerText,
    supporting_numbers,
  };

  const latency_ms = geminiLatencyMs ?? Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_2_arbitrage',
    step_order: 2,
    tool_called: 'query_host_ledger',
    input_summary: `host_id=${host.id}, q="${payload.natural_language_question.slice(0, 100)}"`,
    reasoning_summary: `Answered host ledger question for ${host.host_name}: +Rs ${result.supporting_numbers.delta_pkr.toFixed(2)} above NEPRA across ${result.supporting_numbers.sessions_counted} sessions.`,
    decision_output: {
      ...result,
      gemini_live: geminiLive,
      gemini_mode: geminiLive ? 'live' : 'fallback',
      model: geminiLive ? GEMINI_REASONING_MODEL : 'deterministic_fallback',
      tool_calls_executed: toolCallsExecuted,
    },
    latency_ms,
  });

  return { result, logs: [log] };
}

export async function runAgent3DraftBrief(payload: {
  selected_host: RankedSolarHostItem;
  kwh_needed: number;
  language?: 'en' | 'ur' | 'roman';
}): Promise<{ result: UrduBriefResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const lang = payload.language ?? 'ur';
  const host = payload.selected_host;
  const estCost = Math.round(host.price_per_kwh_pkr * payload.kwh_needed);

  const urduText = `${host.host_name} آپ کے لیے منتخب کر لیا گیا ہے (${host.feeder_code}، ریٹ ${host.price_per_kwh_pkr} روپے فی یونٹ)۔ ${payload.kwh_needed.toFixed(1)} یونٹ چارجنگ کا تخمینہ ${estCost} روپے ہے۔`;
  const romanUrduText = `${host.host_name} aap ke liye select ho gaya hai (${host.feeder_code}, rate Rs ${host.price_per_kwh_pkr}/kWh). ${payload.kwh_needed.toFixed(1)} kWh charge taqreeban Rs ${estCost} mein milega.`;

  let audioBase64: string | null = null;
  let geminiLive = false;
  let geminiLatencyMs: number | null = null;

  if (isGeminiConfigured()) {
    try {
      const ttsPrompt =
        lang === 'en'
          ? `${host.host_name} has been matched for you at ${host.price_per_kwh_pkr} rupees per kilowatt-hour. Estimated charge cost is ${estCost} rupees.`
          : urduText;
      const ttsResp = await callGemini({
        model: GEMINI_TTS_MODEL,
        userParts: [
          {
            role: 'user',
            parts: [
              {
                text: ttsPrompt,
                speechMetadata: {
                  style: 'Clear, helpful Pakistani EV dispatch assistant',
                },
              },
            ],
          },
        ],
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      });
      geminiLatencyMs = ttsResp.latency_ms;
      audioBase64 =
        ttsResp.response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ??
        null;
      geminiLive = Boolean(audioBase64);
    } catch {
      audioBase64 = null;
    }
  }

  const result: UrduBriefResult = {
    language: lang,
    urdu_text: urduText,
    roman_urdu_text: romanUrduText,
    audio_base64: audioBase64,
    mime_type: 'audio/wav',
    has_audio: Boolean(audioBase64),
    transcript_present: Boolean(urduText.trim()),
  };

  const latency_ms = geminiLatencyMs ?? Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'generate_urdu_voice_brief',
    input_summary: `host=${host.host_name}, kwh=${payload.kwh_needed}, lang=${lang}`,
    reasoning_summary: `Prepared bilingual Urdu/Roman-Urdu dispatch brief for ${host.host_name}${audioBase64 ? ' with Gemini WAV audio' : ' (transcript ready, browser Web Speech fallback available)'}.`,
    decision_output: {
      urdu_text: result.urdu_text,
      roman_urdu_text: result.roman_urdu_text,
      has_audio: result.has_audio,
      transcript_present: result.transcript_present,
      gemini_live: geminiLive,
      gemini_mode: geminiLive ? 'live' : 'fallback',
      model: geminiLive ? GEMINI_TTS_MODEL : 'web_speech_fallback',
    },
    latency_ms,
  });

  return { result, logs: [log] };
}

export async function route_to_agent(
  agent_name: AgentName,
  action: string,
  payload: Record<string, unknown> = {},
): Promise<{ result: unknown; logs: AgentExecutionLog[] }> {
  if (agent_name === 'agent_0_orchestrator' && action === 'init') {
    return runAgent0Init(
      payload as { vehicle_model?: string; origin_zone?: string },
    );
  }
  if (agent_name === 'agent_1_vision_voice' && action === 'vision') {
    return runAgent1Vision(
      payload as Parameters<typeof runAgent1Vision>[0],
    );
  }
  if (agent_name === 'agent_1_vision_voice' && action === 'voice') {
    return runAgent1Voice(
      payload as Parameters<typeof runAgent1Voice>[0],
    );
  }
  if (agent_name === 'agent_1_vision_voice' && action === 'triage') {
    return runAgent1Triage(
      payload as Parameters<typeof runAgent1Triage>[0],
    );
  }
  if (agent_name === 'agent_2_arbitrage' && action === 'arbitrage') {
    return runAgent2Arbitrage(
      payload as Parameters<typeof runAgent2Arbitrage>[0],
    );
  }
  if (agent_name === 'agent_2_arbitrage' && action === 'host_ledger_query') {
    return runAgent2HostLedgerQuery(
      payload as { host_id: string; natural_language_question: string },
    );
  }
  if (agent_name === 'agent_3_escrow_guardian' && action === 'draft_brief') {
    return runAgent3DraftBrief(
      payload as Parameters<typeof runAgent3DraftBrief>[0],
    );
  }
  if (agent_name === 'agent_3_escrow_guardian' && action === 'lock_escrow') {
    return runAgent3LockEscrow(
      payload as Parameters<typeof runAgent3LockEscrow>[0],
    );
  }
  if (agent_name === 'agent_3_escrow_guardian' && action === 'verify_pin') {
    return runAgent3VerifyPin(
      payload as { session_id: string; pin: string },
    );
  }
  if (
    agent_name === 'agent_3_escrow_guardian' &&
    action === 'complete_session'
  ) {
    return runAgent3CompleteSession(payload as { session_id: string });
  }
  if (agent_name === 'agent_3_escrow_guardian' && action === 'feeder_outage') {
    return runAgent3FeederOutage(
      payload as {
        session_id: string;
        delivered_kwh: number;
        language?: 'en' | 'ur' | 'roman';
      },
    );
  }
  if (agent_name === 'agent_3_escrow_guardian' && action === 'host_fault') {
    return runAgent3HostFault(
      payload as { session_id: string; delivered_kwh: number },
    );
  }
  throw new Error(`Unsupported route action ${agent_name}.${action}`);
}
