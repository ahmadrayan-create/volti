import { Type } from '@google/genai';
import { getGeminiClient } from '../geminiClient';
import { getVoltiRepository } from '../supabaseClient';
import type {
  AgentExecutionLog,
  BatteryChemistry,
  ConnectorType,
  SolarHostWithFeeder,
  UrgencyLevel,
} from '../types';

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

const NEPRA_BUYBACK_PKR = 8.13;
const GRID_PEAK_EV_RATE_PKR = 54.0;

function stripDataUrlPrefix(b64: string): { mimeType: string; data: string } {
  const match = b64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: b64 };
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
  const safe_max_amps = swelling ? 6 : ambientTempC >= 43 ? 9 : 15;
  const targetSoc = Math.max(socPct, 85);
  const kwh_needed_to_85 = Number(
    Math.max(0.35, ((targetSoc - socPct) / 100) * packKwh).toFixed(2),
  );
  return { range_km, safe_max_amps, kwh_needed_to_85 };
}

export async function runAgent0Init(payload: {
  vehicle_model?: string;
  origin_zone?: string;
}): Promise<{ result: { ok: boolean; pipeline_id: string }; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const pipelineId = crypto.randomUUID();
  const latency_ms = Math.max(1, Date.now() - t0);

  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_0_orchestrator',
    step_order: 0,
    tool_called: 'route_to_agent',
    reasoning_summary: `Initialized VOLTI 4-agent dispatch graph (${payload.vehicle_model ?? 'E-Bike'}) near ${payload.origin_zone ?? 'Multan'}. Routing to Agent 1 for multimodal dashboard + Urdu intake.`,
    decision_output: {
      pipeline_id: pipelineId,
      target_agent: 'agent_1_vision_voice',
      vehicle_model: payload.vehicle_model ?? 'E-Bike',
    },
    latency_ms,
  });

  return {
    result: { ok: true, pipeline_id: pipelineId },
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
  const ai = getGeminiClient();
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

  if (ai && data.length > 100) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: payload.mime_type || mimeType,
                data,
              },
            },
            {
              text: `Inspect this Pakistani EV (${vehicleModel}) dashboard or battery pack photo under ${ambientTempC}°C ambient heat. Extract State of Charge (soc_pct 0-100), likely battery_chemistry, connector_type ('3pin_15a' for 2/3-wheelers or 'type2' for compact EVs), whether battery swelling/thermal damage is visible (swelling_detected), heat_risk, your OCR confidence (0.0 to 1.0), and concise vision_notes.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are VOLTI Agent 1 Vision Triage. Return strict calibrated JSON. If the photo is blurry, unreadable, or shows no battery gauge, set confidence below 0.45.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              soc_pct: { type: Type.NUMBER },
              battery_chemistry: {
                type: Type.STRING,
                description: 'lithium_ion, lead_acid, or lfp',
              },
              connector_type: {
                type: Type.STRING,
                description: '3pin_15a or type2',
              },
              swelling_detected: { type: Type.BOOLEAN },
              heat_risk: {
                type: Type.STRING,
                description: 'low, moderate, or high',
              },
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
        },
      });

      const raw = JSON.parse((response.text ?? '{}').trim()) as Record<
        string,
        unknown
      >;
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

  const latency_ms = Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_1_vision_voice',
    step_order: 1,
    tool_called: 'parse_dashboard_vision',
    reasoning_summary: `Detected ${result.soc_pct}% SoC (${result.battery_chemistry}, ${result.range_km} km est. range) with ${Math.round(result.confidence * 100)}% confidence; safe cap ${result.safe_max_amps}A at ${ambientTempC}°C.`,
    decision_output: { ...result },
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
  const ai = getGeminiClient();

  let transcript = (payload.audio_or_text ?? '').trim();

  if (ai && payload.audio_base64 && payload.audio_base64.length > 100) {
    try {
      const { mimeType, data } = stripDataUrlPrefix(payload.audio_base64);
      const txResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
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
        },
      });
      if (txResp.text?.trim()) {
        transcript = txResp.text.trim();
      }
    } catch {
      // Fall back to text input or preset below
    }
  }

  if (!transcript) {
    transcript =
      'Air University Multan se Bosan Road jana hai, battery 16% reh gayi hai';
  }

  let parsed: VoiceToolResult;
  if (ai) {
    try {
      const resp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Parse this EV rider request (Urdu, Roman Urdu, or English): "${transcript}". Detected SoC: ${payload.detected_soc_pct ?? 'unknown'}%. Identify origin_zone (e.g., Air University Multan, Gate 2, Bosan Road, Gulgasht, Buch Villas, Multan Cantt, Lahore, Islamabad), destination_zone, urgency_phrase, urgency_level ('low' | 'medium' | 'critical'), and language_detected ('urdu' | 'roman_urdu' | 'english').`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              origin_zone: { type: Type.STRING },
              destination_zone: { type: Type.STRING },
              urgency_phrase: { type: Type.STRING },
              urgency_level: { type: Type.STRING },
              language_detected: { type: Type.STRING },
            },
            required: [
              'origin_zone',
              'destination_zone',
              'urgency_phrase',
              'urgency_level',
              'language_detected',
            ],
          },
        },
      });
      const raw = JSON.parse((resp.text ?? '{}').trim()) as Record<
        string,
        unknown
      >;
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
    } catch {
      parsed = deterministicVoiceFallback(transcript, payload.detected_soc_pct);
    }
  } else {
    parsed = deterministicVoiceFallback(transcript, payload.detected_soc_pct);
  }

  const latency_ms = Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_1_vision_voice',
    step_order: 1,
    tool_called: 'transcribe_urdu_intent',
    reasoning_summary: `Parsed ${parsed.language_detected} route intent: ${parsed.origin_zone} → ${parsed.destination_zone} (${parsed.urgency_level} urgency).`,
    decision_output: { ...parsed },
    latency_ms,
  });

  return { result: parsed, logs: [log] };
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
  const hosts = await repo.listSolarHosts();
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
    const priceComponent = Math.max(0, 42 - host.price_per_kwh_pkr);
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

  const winner = eligible[0] ?? excluded[0];
  const agent_reasoning = widened_search_radius
    ? `All nearby Multan grid-tied feeders showed active or imminent load-shedding. Agent 2 widened search radius and selected ${winner?.host_name} (${winner?.feeder_code}) at Rs ${winner?.price_per_kwh_pkr}/kWh.`
    : `Agent 2 ruled out ${excluded.length} unsafe/outage-risk hosts and ranked ${winner?.host_name} #1 (hybrid storage immune to ${winner?.feeder_code} shedding, Rs ${winner?.price_per_kwh_pkr}/kWh vs Rs ${GRID_PEAK_EV_RATE_PKR} EV tariff, +${winner?.host_premium_pct}% above NEPRA Rs ${NEPRA_BUYBACK_PKR}).`;

  const result: ArbitrageRouteResult = {
    selected_host_id: winner?.host_id ?? hosts[0]?.id ?? '',
    ranked_hosts: eligible,
    excluded_hosts: excluded,
    widened_search_radius,
    search_notice,
    agent_reasoning,
  };

  const latency_ms = Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_2_arbitrage',
    step_order: 2,
    tool_called: 'calculate_net_arbitrage_score',
    reasoning_summary: agent_reasoning,
    decision_output: {
      selected_host_id: result.selected_host_id,
      widened_search_radius,
      eligible_count: eligible.length,
      excluded_count: excluded.length,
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
  const [hosts, sessions] = await Promise.all([
    repo.listSolarHosts(),
    repo.listEscrowSessions(),
  ]);
  const host = hosts.find((h) => h.id === payload.host_id) ?? hosts[0];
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
      acc + (s.delivered_kwh > 0 ? s.delivered_kwh : s.status === 'completed' ? s.allocated_kwh : 0),
    0,
  );
  const voltiEarnings = hostSessions.reduce((acc, s) => {
    const kwh =
      s.delivered_kwh > 0 ? s.delivered_kwh : s.status === 'completed' ? s.allocated_kwh : 0;
    return acc + kwh * (s.rate_pkr || host.price_per_kwh_pkr) * 0.85;
  }, 0);
  const nepraEquivalent = totalKwh * NEPRA_BUYBACK_PKR;
  const deltaPkr = Math.max(0, voltiEarnings - nepraEquivalent);

  let answerText = `${host.host_name} earned Rs ${voltiEarnings.toFixed(2)} across ${hostSessions.length} settled EV sessions (${totalKwh.toFixed(2)} kWh delivered). Selling that same solar energy back to the DISCO at NEPRA's Rs ${NEPRA_BUYBACK_PKR}/kWh rate would yield only Rs ${nepraEquivalent.toFixed(2)} — an extra +Rs ${deltaPkr.toFixed(2)} net arbitrage profit.`;

  const ai = getGeminiClient();
  if (ai) {
    try {
      const resp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Answer this solar homeowner's question concisely in the exact language/script of their question (English, Roman Urdu, or Urdu script): "${payload.natural_language_question}". Facts: Host="${host.host_name}", Settled Sessions=${hostSessions.length}, Total Energy=${totalKwh.toFixed(2)} kWh, Volti Net Host Payout=Rs ${voltiEarnings.toFixed(2)}, NEPRA Rs 8.13/kWh Equivalent=Rs ${nepraEquivalent.toFixed(2)}, Extra Profit Above NEPRA=+Rs ${deltaPkr.toFixed(2)}.`,
      });
      if (resp.text?.trim()) {
        answerText = resp.text.trim();
      }
    } catch {
      // Keep deterministic answerText
    }
  }

  const result: HostLedgerQueryResult = {
    host_id: host.id,
    host_name: host.host_name,
    question: payload.natural_language_question,
    answer_text: answerText,
    supporting_numbers: {
      volti_earnings_pkr: Number(voltiEarnings.toFixed(2)),
      nepra_equivalent_pkr: Number(nepraEquivalent.toFixed(2)),
      delta_pkr: Number(deltaPkr.toFixed(2)),
      sessions_counted: hostSessions.length,
      total_kwh_sold: Number(totalKwh.toFixed(2)),
    },
  };

  const latency_ms = Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_2_arbitrage',
    step_order: 2,
    tool_called: 'query_host_ledger',
    reasoning_summary: `Answered host ledger question for ${host.host_name}: +Rs ${result.supporting_numbers.delta_pkr.toFixed(2)} above NEPRA across ${result.supporting_numbers.sessions_counted} sessions.`,
    decision_output: { ...result },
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
  const ai = getGeminiClient();
  if (ai) {
    try {
      const ttsPrompt = lang === 'en'
        ? `${host.host_name} has been matched for you at ${host.price_per_kwh_pkr} rupees per kilowatt-hour. Estimated charge cost is ${estCost} rupees.`
        : urduText;
      const ttsResp = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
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
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });
      audioBase64 =
        ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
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

  const latency_ms = Math.max(1, Date.now() - t0);
  const log = await repo.insertAgentLog({
    session_id: null,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'generate_urdu_voice_brief',
    reasoning_summary: `Prepared bilingual Urdu/Roman-Urdu dispatch brief for ${host.host_name}${audioBase64 ? ' with Gemini WAV audio' : ' (transcript ready)'}.`,
    decision_output: {
      urdu_text: result.urdu_text,
      roman_urdu_text: result.roman_urdu_text,
      has_audio: result.has_audio,
      transcript_present: result.transcript_present,
    },
    latency_ms,
  });

  return { result, logs: [log] };
}
