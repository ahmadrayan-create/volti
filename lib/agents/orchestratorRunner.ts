import { Type } from '@google/genai';
import { getVoltiRepository } from '../supabaseClient';
import type {
  AgentExecutionLog,
  ConnectorType,
  DiscoFeeder,
  SolarHostWithFeeder,
  UrgencyLevel,
} from '../types';
import { AGENT_0_SYSTEM_PROMPT } from './agent0_orchestrator';
import { AGENT_1_SYSTEM_PROMPT } from './agent1_vision_voice';
import {
  AGENT_2_SYSTEM_PROMPT,
  calculateNetArbitrageScoreDeclaration,
  checkDiscoFeederScheduleDeclaration,
  queryHostLedgerDeclaration,
  queryNearbySolarHostsDeclaration,
} from './agent2_arbitrage';
import { AGENT_3_SYSTEM_PROMPT } from './agent3_escrow_guardian';
import {
  runAgent3CompleteSession,
  runAgent3FeederOutage,
  runAgent3HostFault,
  runAgent3LockEscrow,
  runAgent3VerifyPin,
  type VoltiBriefLanguage,
} from './agent3Runner';
import { getGeminiClient } from './geminiClient';
import type { Agent2Output, AgentName } from './types';

export interface VisionToolResult {
  soc_pct: number;
  battery_chemistry: 'lithium_ion' | 'lead_acid';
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

export interface HydratedRankedHost {
  host_id: string;
  score: number;
  reason: string;
  host_name: string;
  city: string;
  zone_area: string;
  feeder_code: string;
  inverter_type: 'hybrid_storage' | 'grid_tied';
  price_per_kwh_pkr: number;
  solar_surplus_kw: number;
  max_safe_amps: number;
  safe_max_amps: number;
  rider_savings_pct: number;
  rider_savings_pkr_per_kwh: number;
  host_gain_pct_vs_nepra: number;
  detour_km: number;
  outage_immune: boolean;
  feeder_status: string;
  minutes_until_outage: number | null;
}

export interface ArbitrageRouteResult {
  ranked_hosts: HydratedRankedHost[];
  selected_host_id: string;
  raw_agent_output: Agent2Output;
}

export interface UrduBriefResult {
  urdu_text: string;
  language?: VoltiBriefLanguage;
  audio_base64: string | null;
  mime_type: string;
}

export interface HostLedgerQueryResult {
  answer_text: string;
  supporting_numbers: {
    volti_earnings_pkr: number;
    nepra_equivalent_pkr: number;
    delta_pkr: number;
    sessions_counted: number;
  };
}

const VEHICLE_PACK_KWH: Record<string, number> = {
  'E-Bike': 2.2,
  'E-Rickshaw-Loader': 4.8,
  'Compact EV': 14.0,
};

const ZONE_COORDS: Record<string, { lat: number; lng: number }> = {
  'Air University Multan': { lat: 30.2584, lng: 71.4981 },
  'Gate 1': { lat: 30.2584, lng: 71.4981 },
  'Gate 2': { lat: 30.2602, lng: 71.5008 },
  'Bosan Road': { lat: 30.2465, lng: 71.4872 },
  Gulgasht: { lat: 30.2238, lng: 71.4719 },
  'Buch Villas': { lat: 30.2791, lng: 71.5245 },
  'Northern Bypass': { lat: 30.2912, lng: 71.511 },
  'Johar Town': { lat: 31.4697, lng: 74.2728 },
  'Sector G-11': { lat: 33.6685, lng: 72.9964 },
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function estimateZoneDistanceKm(originZone: string, hostLat: number, hostLng: number): number {
  const matchedKey = Object.keys(ZONE_COORDS).find((k) =>
    originZone.toLowerCase().includes(k.toLowerCase()),
  );
  const coords = matchedKey ? ZONE_COORDS[matchedKey] : ZONE_COORDS['Air University Multan'];
  return Math.max(0.2, haversineKm(coords.lat, coords.lng, hostLat, hostLng));
}

export function computeRangeAndAmps(
  socPct: number,
  batteryChemistry: 'lithium_ion' | 'lead_acid',
  vehicleModel: string,
  ambientTempC = 45,
) {
  const fullRangeKm =
    vehicleModel === 'Compact EV' ? 140 : vehicleModel === 'E-Rickshaw-Loader' ? 85 : 65;
  const packKwh = VEHICLE_PACK_KWH[vehicleModel] ?? 2.2;
  const clampedSoc = Math.max(0, Math.min(100, socPct));
  const range_km = Number(((clampedSoc / 100) * fullRangeKm).toFixed(1));

  let safe_max_amps = batteryChemistry === 'lead_acid' ? 12 : 16;
  if (ambientTempC >= 42) {
    safe_max_amps = batteryChemistry === 'lead_acid' ? 8 : 10;
  }
  const targetSoc = Math.max(clampedSoc, 85);
  const kwh_needed_to_85 = Number(
    Math.max(0.25, ((targetSoc - clampedSoc) / 100) * packKwh).toFixed(2),
  );

  return { range_km, safe_max_amps, kwh_needed_to_85 };
}

async function logOrchestratorStep(params: {
  session_id?: string | null;
  agent_name: AgentName;
  step_order: number;
  tool_called: string;
  input_summary: string;
  decision_output: Record<string, unknown>;
  latency_ms: number;
}): Promise<AgentExecutionLog> {
  const repo = getVoltiRepository();
  return repo.insertAgentLog({
    session_id: params.session_id ?? null,
    agent_name: params.agent_name,
    step_order: params.step_order,
    tool_called: params.tool_called,
    input_summary: params.input_summary,
    decision_output: params.decision_output,
    latency_ms: params.latency_ms,
  });
}

async function runAgent1Vision(payload: {
  image_base64: string;
  mime_type?: string;
  vehicle_model: string;
  ambient_temp_c?: number;
}): Promise<VisionToolResult> {
  const ai = getGeminiClient();
  const base64Clean = payload.image_base64.includes(',')
    ? payload.image_base64.split(',')[1]
    : payload.image_base64;
  const mimeType = payload.mime_type || 'image/jpeg';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Clean,
          },
        },
        {
          text: `Analyze this Pakistani EV (${payload.vehicle_model}) instrument cluster or battery pack photo. Extract the exact State of Charge (soc_pct), infer battery_chemistry ('lithium_ion' or 'lead_acid'), connector_type ('3pin_15a' or 'type2'), whether physical swelling/bulging/burn discoloration is visible (swelling_detected), heat_risk ('low'|'moderate'|'high'), confidence (0.0 to 1.0), and concise vision_notes. Do not fabricate a reading if unclear; lower confidence instead.`,
        },
      ],
    },
    config: {
      systemInstruction: AGENT_1_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          soc_pct: { type: Type.NUMBER },
          battery_chemistry: { type: Type.STRING, enum: ['lithium_ion', 'lead_acid'] },
          connector_type: { type: Type.STRING, enum: ['3pin_15a', 'type2'] },
          swelling_detected: { type: Type.BOOLEAN },
          heat_risk: { type: Type.STRING, enum: ['low', 'moderate', 'high'] },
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

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    soc_pct: number;
    battery_chemistry: 'lithium_ion' | 'lead_acid';
    connector_type: ConnectorType;
    swelling_detected: boolean;
    heat_risk: 'low' | 'moderate' | 'high';
    confidence: number;
    vision_notes: string;
  };

  const ambientTemp = payload.ambient_temp_c ?? 46;
  const effectiveHeatRisk =
    parsed.swelling_detected || ambientTemp >= 45 ? 'high' : parsed.heat_risk;

  const rangeCalc = computeRangeAndAmps(
    parsed.soc_pct,
    parsed.battery_chemistry,
    payload.vehicle_model,
    effectiveHeatRisk === 'high' ? 46 : ambientTemp,
  );

  return {
    soc_pct: parsed.soc_pct,
    battery_chemistry: parsed.battery_chemistry,
    connector_type: parsed.connector_type,
    swelling_detected: parsed.swelling_detected,
    heat_risk: effectiveHeatRisk,
    confidence: parsed.confidence,
    vision_notes: parsed.vision_notes,
    range_km: rangeCalc.range_km,
    safe_max_amps: parsed.swelling_detected ? Math.min(8, rangeCalc.safe_max_amps) : rangeCalc.safe_max_amps,
    kwh_needed_to_85: rangeCalc.kwh_needed_to_85,
  };
}

async function runAgent1Voice(payload: {
  audio_or_text?: string;
  audio_base64?: string;
  audio_mime_type?: string;
  detected_soc_pct?: number;
}): Promise<VoiceToolResult> {
  const ai = getGeminiClient();
  let transcript = (payload.audio_or_text ?? '').trim();

  if (payload.audio_base64) {
    const cleanAudio = payload.audio_base64.includes(',')
      ? payload.audio_base64.split(',')[1]
      : payload.audio_base64;
    const transcribeRes = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: payload.audio_mime_type || 'audio/webm',
              data: cleanAudio,
            },
          },
          {
            text: 'Transcribe this Pakistani EV rider voice note accurately in Urdu, Roman-Urdu, or English.',
          },
        ],
      },
    });
    const spoken = (transcribeRes.text ?? '').trim();
    if (spoken) {
      transcript = spoken;
    }
  }

  if (!transcript) {
    throw new Error('No Urdu/Roman-Urdu text or voice recording provided.');
  }

  const intentRes = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Extract structured rider intent from this transcript (detected battery SoC: ${payload.detected_soc_pct ?? 'unknown'}%): "${transcript}". Default origin_zone to "Air University Multan" if Multan/campus is implied, or "Gulgasht" if Gulgasht is requested.`,
    config: {
      systemInstruction: AGENT_1_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          origin_zone: { type: Type.STRING },
          destination_zone: { type: Type.STRING },
          urgency_phrase: { type: Type.STRING },
          urgency_level: { type: Type.STRING, enum: ['critical', 'standard', 'scheduled'] },
          language_detected: { type: Type.STRING, enum: ['urdu', 'roman_urdu', 'english'] },
          raw_urdu_transcript: { type: Type.STRING },
        },
        required: [
          'origin_zone',
          'destination_zone',
          'urgency_phrase',
          'urgency_level',
          'language_detected',
          'raw_urdu_transcript',
        ],
      },
    },
  });

  return JSON.parse((intentRes.text ?? '{}').trim()) as VoiceToolResult;
}

async function runAgent2Arbitrage(payload: {
  triage_profile: {
    detected_soc_pct: number;
    battery_chemistry: string;
    urgency_level: UrgencyLevel;
    origin_zone: string;
    destination_zone: string;
    raw_urdu_transcript: string;
    vision_notes: string;
  };
  connector_type: ConnectorType;
  current_timestamp: string;
  ambient_temp_c: number;
}): Promise<ArbitrageRouteResult> {
  const ai = getGeminiClient();
  const repo = getVoltiRepository();
  const allHosts = await repo.listSolarHosts();
  const allFeeders = await repo.listFeeders();
  const feederMap = new Map<string, DiscoFeeder>(
    allFeeders.map((f) => [f.feeder_code, f]),
  );

  const evalTimeMs = Date.parse(payload.current_timestamp) || Date.now();

  const evaluateOutageProximity = (feeder: DiscoFeeder | undefined) => {
    if (!feeder || !feeder.next_outage_start) {
      return { minutes_until_outage: null as number | null, outage_imminent_within_90m: false };
    }
    const startMs = Date.parse(feeder.next_outage_start);
    const diffMin = Math.round((startMs - evalTimeMs) / 60000);
    const imminent =
      feeder.current_status === 'outage' || (diffMin >= -15 && diffMin <= 90);
    return { minutes_until_outage: diffMin, outage_imminent_within_90m: imminent };
  };

  const executeTool = async (name: string, args: Record<string, unknown>) => {
    if (name === 'query_nearby_solar_hosts') {
      const connector =
        (args.vehicle_connector_type as ConnectorType) || payload.connector_type;
      const zone = String(args.zone || payload.triage_profile.origin_zone || 'Multan');
      const compatible = allHosts.filter(
        (h) => h.is_available && h.connector_types.includes(connector),
      );
      const multanPreferred = compatible.filter((h) =>
        zone.toLowerCase().includes('lahore')
          ? h.city === 'Lahore'
          : zone.toLowerCase().includes('islamabad')
            ? h.city === 'Islamabad'
            : h.city === 'Multan',
      );
      const list = multanPreferred.length >= 3 ? multanPreferred : compatible;
      return {
        hosts: list.map((h) => ({
          id: h.id,
          host_name: h.host_name,
          city: h.city,
          zone_area: h.zone_area,
          feeder_code: h.feeder_code,
          inverter_type: h.inverter_type,
          solar_surplus_kw: h.solar_surplus_kw,
          price_per_kwh_pkr: h.price_per_kwh_pkr,
          earthing_verified: h.earthing_verified,
          max_safe_amps: h.max_safe_amps,
          detour_km: estimateZoneDistanceKm(zone, h.lat, h.lng),
        })),
      };
    }

    if (name === 'check_disco_feeder_schedule') {
      const code = String(args.feeder_code || '');
      const feeder = feederMap.get(code);
      if (!feeder) {
        return { error: `Feeder ${code} not found` };
      }
      const { minutes_until_outage, outage_imminent_within_90m } =
        evaluateOutageProximity(feeder);
      return {
        ...feeder,
        evaluated_at: new Date(evalTimeMs).toISOString(),
        minutes_until_outage,
        outage_imminent_within_90m,
      };
    }

    if (name === 'calculate_net_arbitrage_score') {
      const hostArg = (args.host ?? {}) as { id?: string };
      const host = allHosts.find((h) => h.id === hostArg.id);
      if (!host) {
        return { error: 'Host not found for scoring' };
      }
      const feeder = feederMap.get(host.feeder_code);
      const { minutes_until_outage, outage_imminent_within_90m } =
        evaluateOutageProximity(feeder);
      const isExcluded =
        host.inverter_type === 'grid_tied' &&
        (feeder?.current_status === 'outage' || outage_imminent_within_90m);

      const commercialRate = 42.0;
      const nepraBuyback = 8.13;
      const riderSavingsPct = Number(
        (((commercialRate - host.price_per_kwh_pkr) / commercialRate) * 100).toFixed(1),
      );
      const hostGainPctVsNepra = Number(
        (((host.price_per_kwh_pkr - nepraBuyback) / nepraBuyback) * 100).toFixed(1),
      );
      const detourKm = estimateZoneDistanceKm(
        payload.triage_profile.origin_zone,
        host.lat,
        host.lng,
      );
      const effectiveTemp = Math.max(
        payload.ambient_temp_c,
        feeder?.ambient_temp_c ?? payload.ambient_temp_c,
      );
      const safeMaxAmps =
        effectiveTemp >= 42 ? Math.min(host.max_safe_amps, 10) : host.max_safe_amps;

      let score = 0;
      if (!isExcluded) {
        const hybridBonus = host.inverter_type === 'hybrid_storage' ? 35 : 5;
        const surplusScore = Math.min(20, host.solar_surplus_kw * 2);
        const priceScore = Math.max(0, (commercialRate - host.price_per_kwh_pkr) * 1.4);
        const distancePenalty = detourKm * 4.5;
        const earthingBonus = host.earthing_verified ? 10 : -20;
        score = Number(
          Math.max(
            10,
            hybridBonus + surplusScore + priceScore + earthingBonus - distancePenalty,
          ).toFixed(1),
        );
      }

      const outageClause =
        host.inverter_type === 'hybrid_storage'
          ? `Immune to ${host.feeder_code} outage`
          : feeder?.current_status === 'outage'
            ? `Exposed to active ${host.feeder_code} outage`
            : outage_imminent_within_90m
              ? `Exposed to imminent ${host.feeder_code} outage in ${minutes_until_outage}m`
              : `Grid-tied on ${host.feeder_code}`;

      const savePkr = Math.round((commercialRate - host.price_per_kwh_pkr) * 2);
      const reason = `Host: ${host.host_name} (${host.zone_area}) • Backup: ${
        host.inverter_type === 'hybrid_storage' ? 'Hybrid Solar+Storage' : 'Grid-Tied'
      } (${outageClause}) • Rate: Rs ${host.price_per_kwh_pkr}/kWh (Save Rs ${savePkr} vs. commercial) • Thermal Cap: ${safeMaxAmps}A`;

      return {
        score,
        excluded_due_to_outage: isExcluded,
        rider_savings_pct: riderSavingsPct,
        host_gain_pct_vs_nepra: hostGainPctVsNepra,
        detour_km: detourKm,
        safe_max_amps: safeMaxAmps,
        reason,
      };
    }

    return { error: `Unknown tool: ${name}` };
  };

  const tools = [
    {
      functionDeclarations: [
        queryNearbySolarHostsDeclaration,
        checkDiscoFeederScheduleDeclaration,
        calculateNetArbitrageScoreDeclaration,
      ],
    },
  ];

  const initialPrompt = `Rider triage profile: ${JSON.stringify(payload.triage_profile)}
Vehicle connector: ${payload.connector_type}
Evaluation timestamp: ${new Date(evalTimeMs).toISOString()}
Ambient temperature: ${payload.ambient_temp_c}°C

Step 1: Call query_nearby_solar_hosts for zone "${payload.triage_profile.origin_zone}" and connector "${payload.connector_type}".
Step 2: Call check_disco_feeder_schedule for every distinct feeder_code among the returned hosts.
Step 3: Call calculate_net_arbitrage_score for the candidate hosts.
Step 4: Return ONLY valid JSON with { "ranked_hosts": [{ "host_id", "score", "reason" }], "selected_host_id" } containing the top 3 hosts (with any valid hybrid_storage host ranked #1 whenever a feeder outage is active or imminent within 90 minutes).`;

  const contents: Array<Record<string, unknown>> = [
    { role: 'user', parts: [{ text: initialPrompt }] },
  ];

  let finalJsonText = '';

  for (let turn = 0; turn < 6; turn++) {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contents as never,
      config: {
        systemInstruction: AGENT_2_SYSTEM_PROMPT,
        tools,
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (functionCalls && functionCalls.length > 0 && candidateContent) {
      contents.push(candidateContent as unknown as Record<string, unknown>);
      const responseParts = await Promise.all(
        functionCalls.map(async (fc) => {
          const result = await executeTool(
            fc.name ?? '',
            (fc.args ?? {}) as Record<string, unknown>,
          );
          return {
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: { result },
            },
          };
        }),
      );
      contents.push({ role: 'user', parts: responseParts });
      continue;
    }

    finalJsonText = (response.text ?? '').trim();
    break;
  }

  // Extract JSON from potential markdown code fences
  const jsonMatch = finalJsonText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Agent 2 did not return valid arbitrage ranking JSON.');
  }

  const rawOutput = JSON.parse(jsonMatch[0]) as Agent2Output;
  const hostMap = new Map<string, SolarHostWithFeeder>(allHosts.map((h) => [h.id, h]));

  const hydratedRanked: HydratedRankedHost[] = rawOutput.ranked_hosts
    .slice(0, 3)
    .map((item) => {
      const host = hostMap.get(item.host_id);
      if (!host) {
        throw new Error(`Agent 2 referenced unknown host_id: ${item.host_id}`);
      }
      const feeder = feederMap.get(host.feeder_code);
      const { minutes_until_outage, outage_imminent_within_90m } =
        evaluateOutageProximity(feeder);
      const commercialRate = 42.0;
      const nepraBuyback = 8.13;
      const effectiveTemp = Math.max(
        payload.ambient_temp_c,
        feeder?.ambient_temp_c ?? payload.ambient_temp_c,
      );
      const safeMaxAmps =
        effectiveTemp >= 42 ? Math.min(host.max_safe_amps, 10) : host.max_safe_amps;

      return {
        host_id: host.id,
        score: item.score,
        reason: item.reason,
        host_name: host.host_name,
        city: host.city,
        zone_area: host.zone_area,
        feeder_code: host.feeder_code,
        inverter_type: host.inverter_type,
        price_per_kwh_pkr: host.price_per_kwh_pkr,
        solar_surplus_kw: host.solar_surplus_kw,
        max_safe_amps: host.max_safe_amps,
        safe_max_amps: safeMaxAmps,
        rider_savings_pct: Number(
          (((commercialRate - host.price_per_kwh_pkr) / commercialRate) * 100).toFixed(1),
        ),
        rider_savings_pkr_per_kwh: Number(
          (commercialRate - host.price_per_kwh_pkr).toFixed(2),
        ),
        host_gain_pct_vs_nepra: Number(
          (((host.price_per_kwh_pkr - nepraBuyback) / nepraBuyback) * 100).toFixed(1),
        ),
        detour_km: estimateZoneDistanceKm(
          payload.triage_profile.origin_zone,
          host.lat,
          host.lng,
        ),
        outage_immune:
          host.inverter_type === 'hybrid_storage' ||
          (!outage_imminent_within_90m && feeder?.current_status !== 'outage'),
        feeder_status: feeder?.current_status ?? 'online',
        minutes_until_outage,
      };
    });

  return {
    ranked_hosts: hydratedRanked,
    selected_host_id: rawOutput.selected_host_id || hydratedRanked[0]?.host_id || '',
    raw_agent_output: rawOutput,
  };
}

async function runAgent2HostLedgerQuery(payload: {
  host_id: string;
  natural_language_question: string;
}): Promise<HostLedgerQueryResult> {
  const ai = getGeminiClient();
  const repo = getVoltiRepository();
  const host = await repo.getSolarHostById(payload.host_id);
  if (!host) {
    throw new Error(`Solar host ${payload.host_id} not found`);
  }
  const allSessions = await repo.listEscrowSessions();
  const hostSessions = allSessions.filter((s) => s.host_id === payload.host_id);

  const NEPRA_RATE = 8.13;
  const deliveredSessions = hostSessions.filter(
    (s) => s.status === 'completed' || s.delivered_kwh > 0,
  );

  let voltiEarnings = 0;
  let nepraEquivalent = 0;
  let totalKwh = 0;

  for (const s of deliveredSessions) {
    const kwh =
      s.status === 'completed' && s.delivered_kwh <= 0
        ? s.allocated_kwh
        : s.delivered_kwh;
    totalKwh += kwh;
    voltiEarnings += kwh * s.rate_pkr;
    nepraEquivalent += kwh * NEPRA_RATE;
  }

  const supportingNumbers = {
    volti_earnings_pkr: Number(voltiEarnings.toFixed(2)),
    nepra_equivalent_pkr: Number(nepraEquivalent.toFixed(2)),
    delta_pkr: Number((voltiEarnings - nepraEquivalent).toFixed(2)),
    sessions_counted: deliveredSessions.length,
  };

  const executeLedgerTool = () => ({
    host_id: host.id,
    host_name: host.host_name,
    feeder_code: host.feeder_code,
    current_rate_pkr: host.price_per_kwh_pkr,
    nepra_buyback_rate_pkr: NEPRA_RATE,
    total_delivered_kwh: Number(totalKwh.toFixed(2)),
    total_reservations_on_host: hostSessions.length,
    supporting_numbers: supportingNumbers,
  });

  const tools = [{ functionDeclarations: [queryHostLedgerDeclaration] }];
  const contents: Array<Record<string, unknown>> = [
    {
      role: 'user',
      parts: [
        {
          text: `Host ID: ${payload.host_id}
Question from solar host: "${payload.natural_language_question}"

Step 1: Call query_host_ledger(host_id="${payload.host_id}", natural_language_question="${payload.natural_language_question}").
Step 2: Using the exact returned numbers (and without inventing any figures), write a concise, helpful answer in the EXACT SAME language and script as the user's question (English if asked in English, Urdu script if asked in Urdu script, Roman-Urdu if asked in Roman-Urdu).
Return ONLY valid JSON: { "answer_text": "...", "supporting_numbers": { "volti_earnings_pkr": number, "nepra_equivalent_pkr": number, "delta_pkr": number, "sessions_counted": number } }`,
        },
      ],
    },
  ];

  let finalText = '';
  for (let turn = 0; turn < 3; turn++) {
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contents as never,
      config: {
        systemInstruction: `${AGENT_2_SYSTEM_PROMPT} You also act as the host ledger analyst using query_host_ledger. Always match the user's language/script (English, Urdu script, or Roman-Urdu).`,
        tools,
      },
    });

    const candidateContent = res.candidates?.[0]?.content;
    const functionCalls = res.functionCalls;

    if (functionCalls && functionCalls.length > 0 && candidateContent) {
      contents.push(candidateContent as unknown as Record<string, unknown>);
      const responseParts = functionCalls.map((fc) => ({
        functionResponse: {
          id: fc.id,
          name: fc.name,
          response: { result: executeLedgerTool() },
        },
      }));
      contents.push({ role: 'user', parts: responseParts });
      continue;
    }

    finalText = (res.text ?? '').trim();
    break;
  }

  let answerText = '';
  const match = finalText.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]) as { answer_text?: string };
      if (parsed.answer_text) {
        answerText = parsed.answer_text;
      }
    } catch {
      // fallback below
    }
  }
  if (!answerText) {
    answerText =
      finalText ||
      `Across ${supportingNumbers.sessions_counted} sessions on ${host.host_name}, Volti earned Rs ${supportingNumbers.volti_earnings_pkr.toFixed(2)} vs Rs ${supportingNumbers.nepra_equivalent_pkr.toFixed(2)} under NEPRA Rs 8.13/kWh (+Rs ${supportingNumbers.delta_pkr.toFixed(2)} extra).`;
  }

  return {
    answer_text: answerText,
    supporting_numbers: supportingNumbers,
  };
}

async function runDraftUrduVoiceBrief(payload: {
  selected_host: HydratedRankedHost;
  kwh_needed: number;
  language?: VoltiBriefLanguage;
}): Promise<UrduBriefResult> {
  const ai = getGeminiClient();
  const lang: VoltiBriefLanguage = payload.language ?? 'ur';
  const langDirective =
    lang === 'en'
      ? 'Output ONLY clear, natural English.'
      : lang === 'roman'
        ? 'Output ONLY natural Pakistani Roman-Urdu using Latin letters.'
        : 'Output ONLY Urdu script.';

  const textRes = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Write a short, warm, crystal-clear 2-sentence confirmation brief for a Pakistani EV rider summarizing this draft solar charging match (do NOT claim escrow is already locked; say it is ready to confirm):
Host: ${payload.selected_host.host_name} in ${payload.selected_host.zone_area}
Backup: ${payload.selected_host.inverter_type === 'hybrid_storage' ? 'Hybrid solar backup (immune to load-shedding)' : 'Grid-tied solar'}
Rate: Rs ${payload.selected_host.price_per_kwh_pkr} per kWh
Energy: ${payload.kwh_needed} kWh
Thermal Safe Cap: ${payload.selected_host.safe_max_amps} Amps
${langDirective}`,
    config: {
      systemInstruction: AGENT_3_SYSTEM_PROMPT,
    },
  });

  const urduText = (textRes.text ?? '').trim();

  const ttsRes = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: urduText,
            speechMetadata: {
              style:
                lang === 'en'
                  ? 'Clear, helpful Pakistani EV dispatch assistant speaking English'
                  : 'Clear, helpful Pakistani EV dispatch assistant',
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

  const audioBase64 =
    ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;

  return {
    urdu_text: urduText,
    language: lang,
    audio_base64: audioBase64,
    mime_type: 'audio/wav',
  };
}

export interface RouteToAgentRequest {
  agent_name: AgentName;
  action:
    | 'init'
    | 'vision'
    | 'voice'
    | 'arbitrage'
    | 'host_ledger_query'
    | 'draft_brief'
    | 'lock_escrow'
    | 'verify_pin'
    | 'complete_session'
    | 'host_fault'
    | 'feeder_outage';
  step_order: number;
  session_id?: string | null;
  payload: Record<string, unknown>;
}

export async function routeToAgent(req: RouteToAgentRequest) {
  const startedAt = Date.now();
  const toolMap: Record<RouteToAgentRequest['action'], string> = {
    init: 'route_to_agent',
    vision: 'parse_dashboard_vision',
    voice: 'transcribe_urdu_intent',
    arbitrage: 'calculate_net_arbitrage_score',
    host_ledger_query: 'query_host_ledger',
    draft_brief: 'generate_urdu_voice_brief',
    lock_escrow: 'lock_escrow_session',
    verify_pin: 'issue_smart_socket_pin',
    complete_session: 'lock_escrow_session',
    host_fault: 'trigger_autonomous_reroute',
    feeder_outage: 'trigger_autonomous_reroute',
  };
  const toolCalled = toolMap[req.action];

  // Agent 3 multi-step handlers manage their own granular tool logs; log orchestrator envelope around them.
  const isAgent3MultiStep =
    req.agent_name === 'agent_3_escrow_guardian' &&
    req.action !== 'draft_brief';

  const runningLog = await logOrchestratorStep({
    session_id: req.session_id ?? null,
    agent_name: isAgent3MultiStep ? 'agent_0_orchestrator' : req.agent_name,
    step_order: req.step_order,
    tool_called: isAgent3MultiStep ? 'route_to_agent' : toolCalled,
    input_summary: `route_to_agent(${req.agent_name}) · ${req.action}`,
    decision_output: {
      status: 'running',
      orchestrator_prompt: AGENT_0_SYSTEM_PROMPT.slice(0, 80) + '...',
    },
    latency_ms: 0,
  });

  try {
    let result: unknown;
    let extraLogs: AgentExecutionLog[] = [];

    if (req.agent_name === 'agent_0_orchestrator' && req.action === 'init') {
      result = {
        step_order: 0,
        agent_name: 'agent_0_orchestrator',
        status: 'done',
        summary: `Initialized dispatch pipeline for ${String(req.payload.vehicle_model ?? 'EV')} in ${String(req.payload.origin_zone ?? 'Multan')}.`,
        latency_ms: Math.max(1, Date.now() - startedAt),
      };
    } else if (req.agent_name === 'agent_1_vision_voice' && req.action === 'vision') {
      result = await runAgent1Vision(
        req.payload as {
          image_base64: string;
          mime_type?: string;
          vehicle_model: string;
          ambient_temp_c?: number;
        },
      );
    } else if (req.agent_name === 'agent_1_vision_voice' && req.action === 'voice') {
      result = await runAgent1Voice(
        req.payload as {
          audio_or_text?: string;
          audio_base64?: string;
          audio_mime_type?: string;
          detected_soc_pct?: number;
        },
      );
    } else if (req.agent_name === 'agent_2_arbitrage' && req.action === 'arbitrage') {
      result = await runAgent2Arbitrage(
        req.payload as {
          triage_profile: {
            detected_soc_pct: number;
            battery_chemistry: string;
            urgency_level: UrgencyLevel;
            origin_zone: string;
            destination_zone: string;
            raw_urdu_transcript: string;
            vision_notes: string;
          };
          connector_type: ConnectorType;
          current_timestamp: string;
          ambient_temp_c: number;
        },
      );
    } else if (
      req.agent_name === 'agent_2_arbitrage' &&
      req.action === 'host_ledger_query'
    ) {
      result = await runAgent2HostLedgerQuery(
        req.payload as {
          host_id: string;
          natural_language_question: string;
        },
      );
    } else if (
      req.agent_name === 'agent_3_escrow_guardian' &&
      req.action === 'draft_brief'
    ) {
      result = await runDraftUrduVoiceBrief(
        req.payload as {
          selected_host: HydratedRankedHost;
          kwh_needed: number;
          language?: VoltiBriefLanguage;
        },
      );
    } else if (
      req.agent_name === 'agent_3_escrow_guardian' &&
      req.action === 'lock_escrow'
    ) {
      const res = await runAgent3LockEscrow(
        req.payload as {
          request_id?: string;
          host_id: string;
          allocated_kwh: number;
          vehicle_model?: string;
          battery_chemistry?: string;
          ambient_temp_override?: number;
          language?: VoltiBriefLanguage;
        },
      );
      extraLogs = res.logs;
      result = res;
    } else if (
      req.agent_name === 'agent_3_escrow_guardian' &&
      req.action === 'verify_pin'
    ) {
      const res = await runAgent3VerifyPin(
        req.payload as { session_id: string; pin: string },
      );
      extraLogs = res.logs;
      result = res;
    } else if (
      req.agent_name === 'agent_3_escrow_guardian' &&
      req.action === 'complete_session'
    ) {
      const res = await runAgent3CompleteSession(
        req.payload as { session_id: string },
      );
      extraLogs = res.logs;
      result = res;
    } else if (
      req.agent_name === 'agent_3_escrow_guardian' &&
      req.action === 'host_fault'
    ) {
      const res = await runAgent3HostFault(
        req.payload as { session_id: string; delivered_kwh: number },
      );
      extraLogs = res.logs;
      result = res;
    } else if (
      req.agent_name === 'agent_3_escrow_guardian' &&
      req.action === 'feeder_outage'
    ) {
      const res = await runAgent3FeederOutage(
        req.payload as {
          session_id: string;
          delivered_kwh: number;
          language?: VoltiBriefLanguage;
        },
      );
      extraLogs = res.logs;
      result = res;
    } else {
      throw new Error(
        `Unsupported orchestrator route: ${req.agent_name} / ${req.action}`,
      );
    }

    const latency_ms = Math.max(1, Date.now() - startedAt);
    if (isAgent3MultiStep) {
      return {
        status: 'done' as const,
        latency_ms,
        result,
        logs: [runningLog, ...extraLogs],
      };
    }

    const doneLog = await logOrchestratorStep({
      session_id: req.session_id ?? null,
      agent_name: req.agent_name,
      step_order: req.step_order,
      tool_called: toolCalled,
      input_summary: `completed ${req.action}`,
      decision_output: {
        status: 'done',
        output: result,
      },
      latency_ms,
    });

    return {
      status: 'done' as const,
      latency_ms,
      result,
      logs: [runningLog, doneLog],
    };
  } catch (error) {
    const latency_ms = Math.max(1, Date.now() - startedAt);
    const message = error instanceof Error ? error.message : 'Agent execution error';
    const errorLog = await logOrchestratorStep({
      session_id: req.session_id ?? null,
      agent_name: req.agent_name,
      step_order: req.step_order,
      tool_called: toolCalled,
      input_summary: `error in ${req.action}`,
      decision_output: {
        status: 'error',
        error: message,
      },
      latency_ms,
    });

    return {
      status: 'error' as const,
      latency_ms,
      error: message,
      logs: [runningLog, errorLog],
    };
  }
}
