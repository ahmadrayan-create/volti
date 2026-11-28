import { ThinkingLevel } from '@google/genai';
import { getVoltiRepository } from '../supabaseClient';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../types';
import { checkDiscoFeederScheduleDeclaration, queryNearbySolarHostsDeclaration } from './agent2_arbitrage';
import {
  AGENT_3_SYSTEM_PROMPT,
  triggerAutonomousRerouteDeclaration,
} from './agent3_escrow_guardian';
import { getGeminiClient } from './geminiClient';

export type VoltiBriefLanguage = 'en' | 'ur' | 'roman';

export interface UrduBriefAudioPayload {
  urdu_text: string;
  language?: VoltiBriefLanguage;
  audio_base64: string | null;
  mime_type: string;
}

export interface LockEscrowResult {
  session: EscrowSession;
  host: SolarHostWithFeeder;
  feeder: DiscoFeeder | null;
  thermal_derated: boolean;
  original_max_amps: number;
  safe_max_amps: number;
  thermal_reason: string;
  urdu_brief: UrduBriefAudioPayload | null;
  logs: AgentExecutionLog[];
}

export interface VerifyPinResult {
  outcome: 'activated' | 'earthing_fault_refunded';
  session: EscrowSession;
  host: SolarHostWithFeeder;
  refunded_pkr?: number;
  message: string;
  logs: AgentExecutionLog[];
}

export interface CompleteSessionResult {
  session: EscrowSession;
  host_payout_pkr: number;
  platform_fee_pkr: number;
  logs: AgentExecutionLog[];
}

export interface HostFaultResult {
  session: EscrowSession;
  refunded_pkr: number;
  delivered_host_payout_pkr: number;
  delivered_fee_pkr: number;
  message: string;
  logs: AgentExecutionLog[];
}

export interface FeederOutageResult {
  outcome: 'immune_hybrid' | 'rerouted' | 'refunded_no_backup';
  message: string;
  feeder: DiscoFeeder | null;
  old_session: EscrowSession;
  new_session?: EscrowSession;
  backup_host?: SolarHostWithFeeder;
  backup_feeder?: DiscoFeeder | null;
  refunded_pkr?: number;
  delivered_host_payout_pkr?: number;
  delivered_fee_pkr?: number;
  safe_max_amps?: number;
  thermal_derated?: boolean;
  urdu_brief?: UrduBriefAudioPayload | null;
  logs: AgentExecutionLog[];
}

function computeThermalCap(params: {
  ratedMaxAmps: number;
  ambientTempC: number;
  vehicleModel?: string;
  batteryChemistry?: string;
}) {
  const { ratedMaxAmps, ambientTempC, vehicleModel, batteryChemistry } = params;
  if (ambientTempC < 42) {
    return {
      thermal_derated: false,
      original_max_amps: ratedMaxAmps,
      safe_max_amps: ratedMaxAmps,
      thermal_reason: `Ambient temp ${ambientTempC.toFixed(1)}°C is below 42°C cutoff — full ${ratedMaxAmps}A rated current approved.`,
    };
  }

  const targetCap =
    ambientTempC >= 45 ||
    vehicleModel === 'E-Rickshaw-Loader' ||
    batteryChemistry === 'lead_acid'
      ? 8
      : 10;
  const safeMaxAmps = Math.min(ratedMaxAmps, targetCap);
  const derated = safeMaxAmps < ratedMaxAmps;

  return {
    thermal_derated: derated,
    original_max_amps: ratedMaxAmps,
    safe_max_amps: safeMaxAmps,
    thermal_reason: derated
      ? `Thermal guardrail active (${ambientTempC.toFixed(1)}°C ≥ 42°C): Agent 3 automatically clamped charging current from ${ratedMaxAmps}A to ${safeMaxAmps}A before locking escrow.`
      : `Thermal guardrail active (${ambientTempC.toFixed(1)}°C ≥ 42°C): host rated at ${safeMaxAmps}A within safe ceiling.`,
  };
}

function generateFourDigitPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

async function synthesizeUrduBrief(
  promptText: string,
  language: VoltiBriefLanguage = 'ur',
): Promise<UrduBriefAudioPayload> {
  const ai = getGeminiClient();
  const textRes = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: promptText,
    config: {
      systemInstruction: AGENT_3_SYSTEM_PROMPT,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const urduText = (textRes.text ?? '').trim();

  let audioBase64: string | null = null;
  try {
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
                  language === 'en'
                    ? 'Clear, calm, reassuring Pakistani EV dispatch assistant speaking English'
                    : 'Clear, calm, reassuring Pakistani EV dispatch assistant',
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
      ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
  } catch {
    audioBase64 = null;
  }

  return {
    urdu_text: urduText,
    language,
    audio_base64: audioBase64,
    mime_type: 'audio/wav',
  };
}

export async function runAgent3LockEscrow(payload: {
  request_id?: string;
  host_id: string;
  allocated_kwh: number;
  vehicle_model?: string;
  battery_chemistry?: string;
  ambient_temp_override?: number;
  language?: VoltiBriefLanguage;
}): Promise<LockEscrowResult> {
  const repo = getVoltiRepository();
  const logs: AgentExecutionLog[] = [];

  const t0 = Date.now();
  const host = await repo.getSolarHostById(payload.host_id);
  if (!host) {
    throw new Error(`Solar host ${payload.host_id} not found`);
  }

  // Ensure a valid rider_requests parent row exists (supports direct Workspace B scenario launch)
  let requestId = payload.request_id;
  if (!requestId) {
    const req = await repo.insertRiderRequest({
      rider_name: 'Demo Scenario Rider',
      vehicle_model: payload.vehicle_model ?? 'E-Bike',
      battery_chemistry: payload.battery_chemistry ?? 'lithium_ion',
      detected_soc_pct: 18,
      urgency_level: 'critical',
      origin_zone: host.zone_area,
      destination_zone: 'Bosan Road',
      raw_urdu_transcript: 'Direct Smart Socket demo session',
      vision_notes: 'Direct Scenario 3 launch for Smart Socket & Chaos Simulator',
    });
    requestId = req.id;
  }

  const feeder = host.feeder ?? (await repo.getFeederByCode(host.feeder_code));
  const ambientTempC = payload.ambient_temp_override ?? feeder?.ambient_temp_c ?? 46;
  const thermal = computeThermalCap({
    ratedMaxAmps: host.max_safe_amps,
    ambientTempC,
    vehicleModel: payload.vehicle_model,
    batteryChemistry: payload.battery_chemistry,
  });

  const allocatedKwh = Math.max(0.25, Number(payload.allocated_kwh.toFixed(2)));
  const escrowTotalPkr = Number((allocatedKwh * host.price_per_kwh_pkr).toFixed(2));
  const platformFeePkr = Number((escrowTotalPkr * 0.15).toFixed(2));
  const unlockPin = generateFourDigitPin();

  const session = await repo.insertEscrowSession({
    request_id: requestId,
    host_id: host.id,
    unlock_pin: unlockPin,
    allocated_kwh: allocatedKwh,
    delivered_kwh: 0,
    rate_pkr: host.price_per_kwh_pkr,
    escrow_total_pkr: escrowTotalPkr,
    platform_fee_pkr: platformFeePkr,
    status: 'reserved',
    reroute_reason: null,
  });

  logs.push(
    await repo.insertAgentLog({
      session_id: session.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 3,
      tool_called: 'lock_escrow_session',
      input_summary: `host=${host.host_name}, kwh=${allocatedKwh}, rate=Rs ${host.price_per_kwh_pkr}`,
      decision_output: {
        status: 'done',
        session_id: session.id,
        escrow_total_pkr: escrowTotalPkr,
        platform_fee_pkr: platformFeePkr,
        host_payout_pkr: Number((escrowTotalPkr - platformFeePkr).toFixed(2)),
        thermal_derated: thermal.thermal_derated,
        original_max_amps: thermal.original_max_amps,
        safe_max_amps: thermal.safe_max_amps,
        thermal_reason: thermal.thermal_reason,
      },
      latency_ms: Math.max(1, Date.now() - t0),
    }),
  );

  const tPin = Date.now();
  logs.push(
    await repo.insertAgentLog({
      session_id: session.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 4,
      tool_called: 'issue_smart_socket_pin',
      input_summary: `session_id=${session.id}`,
      decision_output: {
        status: 'done',
        unlock_pin: unlockPin,
        relay_state: 'RELAY LOCKED',
      },
      latency_ms: Math.max(1, Date.now() - tPin),
    }),
  );

  const tBrief = Date.now();
  const briefLang: VoltiBriefLanguage = payload.language ?? 'ur';
  const langInstruction =
    briefLang === 'en'
      ? 'Output ONLY clear, concise English.'
      : briefLang === 'roman'
        ? 'Output ONLY natural Pakistani Roman-Urdu using Latin letters.'
        : 'Output ONLY Urdu script.';
  let urduBrief: UrduBriefAudioPayload | null = null;
  try {
    urduBrief = await synthesizeUrduBrief(
      `Write 2 concise sentences confirming escrow lock for an EV rider:
Host: ${host.host_name} (${host.zone_area})
4-Digit Smart Socket PIN: ${unlockPin.split('').join(' ')}
Energy Locked: ${allocatedKwh} kWh for Rs ${escrowTotalPkr}
Safety Amperage Cap: ${thermal.safe_max_amps} Amps.
${langInstruction}`,
      briefLang,
    );
    logs.push(
      await repo.insertAgentLog({
        session_id: session.id,
        agent_name: 'agent_3_escrow_guardian',
        step_order: 5,
        tool_called: 'generate_urdu_voice_brief',
        input_summary: `session_id=${session.id}, language=${briefLang}`,
        decision_output: {
          status: 'done',
          language: briefLang,
          urdu_text: urduBrief.urdu_text,
          has_audio: Boolean(urduBrief.audio_base64),
        },
        latency_ms: Math.max(1, Date.now() - tBrief),
      }),
    );
  } catch {
    urduBrief = null;
  }

  return {
    session,
    host,
    feeder,
    thermal_derated: thermal.thermal_derated,
    original_max_amps: thermal.original_max_amps,
    safe_max_amps: thermal.safe_max_amps,
    thermal_reason: thermal.thermal_reason,
    urdu_brief: urduBrief,
    logs,
  };
}

export async function runAgent3VerifyPin(payload: {
  session_id: string;
  pin: string;
}): Promise<VerifyPinResult> {
  const startedAt = Date.now();
  const repo = getVoltiRepository();
  const session = await repo.getEscrowSessionById(payload.session_id);
  if (!session) throw new Error('Escrow session not found');

  const host = await repo.getSolarHostById(session.host_id);
  if (!host) throw new Error('Solar host not found');

  if (payload.pin.trim() !== session.unlock_pin) {
    throw new Error(`Incorrect 4-digit PIN. Expected ${session.unlock_pin} for this Smart Socket.`);
  }

  // Earthing guardrail check before closing physical relay
  if (!host.earthing_verified) {
    const refunded = await repo.updateEscrowSession(session.id, {
      status: 'refunded',
      reroute_reason: 'earthing_verification_failed',
    });
    const log = await repo.insertAgentLog({
      session_id: session.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 5,
      tool_called: 'trigger_autonomous_reroute',
      input_summary: `earthing check failed on ${host.host_name}`,
      decision_output: {
        status: 'done',
        outcome: 'refunded',
        earthing_verified: false,
        refunded_pkr: session.escrow_total_pkr,
      },
      latency_ms: Math.max(1, Date.now() - startedAt),
    });
    return {
      outcome: 'earthing_fault_refunded',
      session: refunded ?? { ...session, status: 'refunded' },
      host,
      refunded_pkr: session.escrow_total_pkr,
      message: `Earthing check failed on ${host.host_name}. Relay locked and Rs ${session.escrow_total_pkr.toFixed(2)} refunded.`,
      logs: [log],
    };
  }

  const activated = await repo.updateEscrowSession(session.id, { status: 'active' });
  const log = await repo.insertAgentLog({
    session_id: session.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 5,
    tool_called: 'issue_smart_socket_pin',
    input_summary: `PIN verified for session ${session.id}`,
    decision_output: {
      status: 'done',
      transition: 'reserved -> active',
      earthing_verified: true,
      relay_state: 'CHARGING ACTIVE',
    },
    latency_ms: Math.max(1, Date.now() - startedAt),
  });

  return {
    outcome: 'activated',
    session: activated ?? { ...session, status: 'active' },
    host,
    message: 'PIN accepted. Earthing verified and Smart Socket relay energized.',
    logs: [log],
  };
}

export async function runAgent3CompleteSession(payload: {
  session_id: string;
}): Promise<CompleteSessionResult> {
  const startedAt = Date.now();
  const repo = getVoltiRepository();
  const session = await repo.getEscrowSessionById(payload.session_id);
  if (!session) throw new Error('Escrow session not found');

  const completed = await repo.updateEscrowSession(session.id, {
    delivered_kwh: session.allocated_kwh,
    status: 'completed',
  });

  const hostPayoutPkr = Number(
    (session.escrow_total_pkr - session.platform_fee_pkr).toFixed(2),
  );

  const log = await repo.insertAgentLog({
    session_id: session.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 6,
    tool_called: 'lock_escrow_session',
    input_summary: `Finalize settlement for ${session.allocated_kwh} kWh`,
    decision_output: {
      status: 'done',
      transition: 'active -> completed',
      delivered_kwh: session.allocated_kwh,
      escrow_total_pkr: session.escrow_total_pkr,
      host_payout_pkr: hostPayoutPkr,
      platform_fee_pkr: session.platform_fee_pkr,
    },
    latency_ms: Math.max(1, Date.now() - startedAt),
  });

  return {
    session: completed ?? {
      ...session,
      delivered_kwh: session.allocated_kwh,
      status: 'completed',
    },
    host_payout_pkr: hostPayoutPkr,
    platform_fee_pkr: session.platform_fee_pkr,
    logs: [log],
  };
}

export async function runAgent3HostFault(payload: {
  session_id: string;
  delivered_kwh: number;
}): Promise<HostFaultResult> {
  const startedAt = Date.now();
  const repo = getVoltiRepository();
  const session = await repo.getEscrowSessionById(payload.session_id);
  if (!session) throw new Error('Escrow session not found');

  const deliveredClamped = Math.min(
    session.allocated_kwh,
    Math.max(0, Number(payload.delivered_kwh.toFixed(2))),
  );
  const deliveredTotalPkr = Number((deliveredClamped * session.rate_pkr).toFixed(2));
  const deliveredFeePkr = Number((deliveredTotalPkr * 0.15).toFixed(2));
  const deliveredHostPayoutPkr = Number((deliveredTotalPkr - deliveredFeePkr).toFixed(2));
  const refundedPkr = Number((session.escrow_total_pkr - deliveredTotalPkr).toFixed(2));

  const refunded = await repo.updateEscrowSession(session.id, {
    delivered_kwh: deliveredClamped,
    status: 'refunded',
    reroute_reason: 'host_earthing_fault_no_backup',
  });

  const log = await repo.insertAgentLog({
    session_id: session.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 6,
    tool_called: 'trigger_autonomous_reroute',
    input_summary: `Host fault at ${deliveredClamped} kWh; no viable backup`,
    decision_output: {
      status: 'done',
      transition: 'active -> refunded',
      delivered_kwh: deliveredClamped,
      delivered_host_payout_pkr: deliveredHostPayoutPkr,
      delivered_fee_pkr: deliveredFeePkr,
      refunded_pkr: refundedPkr,
      reconciled_total_pkr: Number(
        (deliveredHostPayoutPkr + deliveredFeePkr + refundedPkr).toFixed(2),
      ),
    },
    latency_ms: Math.max(1, Date.now() - startedAt),
  });

  return {
    session: refunded ?? {
      ...session,
      delivered_kwh: deliveredClamped,
      status: 'refunded',
      reroute_reason: 'host_earthing_fault_no_backup',
    },
    refunded_pkr: refundedPkr,
    delivered_host_payout_pkr: deliveredHostPayoutPkr,
    delivered_fee_pkr: deliveredFeePkr,
    message: `Host earthing fault detected. Relay tripped safely and Rs ${refundedPkr.toFixed(2)} refunded to rider.`,
    logs: [log],
  };
}

export async function runAgent3FeederOutage(payload: {
  session_id: string;
  delivered_kwh: number;
  language?: VoltiBriefLanguage;
}): Promise<FeederOutageResult> {
  const repo = getVoltiRepository();
  const logs: AgentExecutionLog[] = [];

  const session = await repo.getEscrowSessionById(payload.session_id);
  if (!session) throw new Error('Escrow session not found');

  const currentHost = await repo.getSolarHostById(session.host_id);
  if (!currentHost) throw new Error('Current solar host not found');

  // Step 1: Flip the session's host feeder to current_status: 'outage' in disco_feeders
  const tFeeder = Date.now();
  const updatedFeeder = await repo.updateFeederStatus(currentHost.feeder_code, 'outage');

  // Step 2: Agent 3 evaluates feeder outage via Gemini + real tools (< ~2s)
  const ai = getGeminiClient();
  const allHosts = await repo.listSolarHosts();

  let geminiDecision: {
    action: 'immune_hybrid' | 'reroute' | 'refund';
    reason: string;
    selected_backup_host_id?: string;
  } = {
    action: currentHost.inverter_type === 'hybrid_storage' ? 'immune_hybrid' : 'reroute',
    reason: '',
  };

  const tools = [
    {
      functionDeclarations: [
        checkDiscoFeederScheduleDeclaration,
        queryNearbySolarHostsDeclaration,
        triggerAutonomousRerouteDeclaration,
      ],
    },
  ];

  const contents: Array<Record<string, unknown>> = [
    {
      role: 'user',
      parts: [
        {
          text: `URGENT GRID EVENT: DISCO feeder ${currentHost.feeder_code} just tripped to 'outage' during active session ${session.id}.
Current host: ${currentHost.host_name} (id=${currentHost.id}, zone=${currentHost.zone_area}, inverter_type=${currentHost.inverter_type}).
Delivered so far: ${payload.delivered_kwh} / ${session.allocated_kwh} kWh.
1. Call check_disco_feeder_schedule('${currentHost.feeder_code}').
2. If current host inverter_type is 'hybrid_storage', stop and return JSON { "action": "immune_hybrid", "reason": "Host has battery backup, outage has no effect" }.
3. If current host inverter_type is 'grid_tied', call query_nearby_solar_hosts(zone='${currentHost.zone_area}', vehicle_connector_type='3pin_15a'), pick the nearest available hybrid_storage host (earthing_verified=true), call trigger_autonomous_reroute, and return JSON { "action": "reroute", "reason": "...", "selected_backup_host_id": "..." }.`,
        },
      ],
    },
  ];

  let rerouteToolCalled = false;
  let backupHostCandidate: SolarHostWithFeeder | undefined;

  const findNearestHybridBackup = () =>
    allHosts.find(
      (h) =>
        h.id !== currentHost.id &&
        h.is_available &&
        h.earthing_verified &&
        h.inverter_type === 'hybrid_storage',
    );

  for (let turn = 0; turn < 4; turn++) {
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contents as never,
      config: {
        systemInstruction: AGENT_3_SYSTEM_PROMPT,
        tools,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const candidateContent = res.candidates?.[0]?.content;
    const functionCalls = res.functionCalls;

    if (functionCalls && functionCalls.length > 0 && candidateContent) {
      contents.push(candidateContent as unknown as Record<string, unknown>);
      const parts = await Promise.all(
        functionCalls.map(async (fc) => {
          const tCall = Date.now();
          let toolResult: Record<string, unknown> = {};

          if (fc.name === 'check_disco_feeder_schedule') {
            toolResult = {
              feeder: updatedFeeder,
              current_host_inverter_type: currentHost.inverter_type,
              battery_backup_immune: currentHost.inverter_type === 'hybrid_storage',
            };
            logs.push(
              await repo.insertAgentLog({
                session_id: session.id,
                agent_name: 'agent_3_escrow_guardian',
                step_order: logs.length + 6,
                tool_called: 'check_disco_feeder_schedule',
                input_summary: `feeder_code=${currentHost.feeder_code}`,
                decision_output: {
                  status: 'done',
                  current_status: updatedFeeder?.current_status ?? 'outage',
                  host_inverter_type: currentHost.inverter_type,
                },
                latency_ms: Math.max(1, Date.now() - tCall),
              }),
            );
          } else if (fc.name === 'query_nearby_solar_hosts') {
            const hybridHosts = allHosts.filter(
              (h) =>
                h.id !== currentHost.id &&
                h.is_available &&
                h.earthing_verified &&
                h.inverter_type === 'hybrid_storage',
            );
            backupHostCandidate = hybridHosts[0];
            toolResult = {
              hybrid_backups: hybridHosts.map((h) => ({
                id: h.id,
                host_name: h.host_name,
                zone_area: h.zone_area,
                city: h.city,
                inverter_type: h.inverter_type,
                price_per_kwh_pkr: h.price_per_kwh_pkr,
                max_safe_amps: h.max_safe_amps,
              })),
            };
            logs.push(
              await repo.insertAgentLog({
                session_id: session.id,
                agent_name: 'agent_3_escrow_guardian',
                step_order: logs.length + 6,
                tool_called: 'query_nearby_solar_hosts',
                input_summary: `zone=${currentHost.zone_area}, filter=hybrid_storage`,
                decision_output: {
                  status: 'done',
                  candidates_found: hybridHosts.length,
                  nearest_hybrid_id: backupHostCandidate?.id ?? null,
                },
                latency_ms: Math.max(1, Date.now() - tCall),
              }),
            );
          } else if (fc.name === 'trigger_autonomous_reroute') {
            rerouteToolCalled = true;
            backupHostCandidate = backupHostCandidate ?? findNearestHybridBackup();
            toolResult = {
              acknowledged: true,
              backup_host_id: backupHostCandidate?.id ?? null,
            };
          }

          return {
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: { result: toolResult },
            },
          };
        }),
      );
      contents.push({ role: 'user', parts });
      continue;
    }

    const txt = (res.text ?? '').trim();
    const match = txt.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        geminiDecision = JSON.parse(match[0]);
      } catch {
        // Keep structured fallback derived from tool state
      }
    }
    break;
  }

  // Ensure check_disco_feeder_schedule log exists even if Gemini responded directly
  if (!logs.some((l) => l.tool_called === 'check_disco_feeder_schedule')) {
    logs.push(
      await repo.insertAgentLog({
        session_id: session.id,
        agent_name: 'agent_3_escrow_guardian',
        step_order: 6,
        tool_called: 'check_disco_feeder_schedule',
        input_summary: `feeder_code=${currentHost.feeder_code}`,
        decision_output: {
          status: 'done',
          current_status: 'outage',
          host_inverter_type: currentHost.inverter_type,
        },
        latency_ms: Math.max(1, Date.now() - tFeeder),
      }),
    );
  }

  // Case A: Hybrid Storage Host -> Outage has no effect!
  if (currentHost.inverter_type === 'hybrid_storage') {
    const immuneMsg =
      'Host has battery backup, outage has no effect. Session remains active on hybrid solar+storage.';
    logs.push(
      await repo.insertAgentLog({
        session_id: session.id,
        agent_name: 'agent_3_escrow_guardian',
        step_order: logs.length + 6,
        tool_called: 'check_disco_feeder_schedule',
        input_summary: `Outage on ${currentHost.feeder_code} evaluated against hybrid_storage`,
        decision_output: {
          status: 'done',
          action: 'no_reroute_needed',
          reason: immuneMsg,
          inverter_type: 'hybrid_storage',
        },
        latency_ms: Math.max(1, Date.now() - tFeeder),
      }),
    );

    return {
      outcome: 'immune_hybrid',
      message: immuneMsg,
      feeder: updatedFeeder,
      old_session: session,
      logs,
    };
  }

  // Case B: Grid-Tied Host -> Autonomous Reroute + Partial Escrow Reconciliation
  const deliveredClamped = Math.min(
    session.allocated_kwh,
    Math.max(0, Number(payload.delivered_kwh.toFixed(2))),
  );
  const deliveredTotalPkr = Number((deliveredClamped * session.rate_pkr).toFixed(2));
  const deliveredFeePkr = Number((deliveredTotalPkr * 0.15).toFixed(2));
  const deliveredHostPayoutPkr = Number((deliveredTotalPkr - deliveredFeePkr).toFixed(2));
  const refundedPkr = Number((session.escrow_total_pkr - deliveredTotalPkr).toFixed(2));

  const chosenBackup =
    allHosts.find(
      (h) =>
        h.id === geminiDecision.selected_backup_host_id &&
        h.id !== currentHost.id &&
        h.inverter_type === 'hybrid_storage',
    ) ??
    backupHostCandidate ??
    findNearestHybridBackup();

  if (!chosenBackup) {
    const refundedOld = await repo.updateEscrowSession(session.id, {
      delivered_kwh: deliveredClamped,
      status: 'refunded',
      reroute_reason: 'feeder_outage_no_hybrid_backup',
    });

    logs.push(
      await repo.insertAgentLog({
        session_id: session.id,
        agent_name: 'agent_3_escrow_guardian',
        step_order: logs.length + 6,
        tool_called: 'trigger_autonomous_reroute',
        input_summary: `No hybrid backup found after ${currentHost.feeder_code} outage`,
        decision_output: {
          status: 'done',
          transition: 'active -> refunded',
          refunded_pkr: refundedPkr,
        },
        latency_ms: Math.max(1, Date.now() - tFeeder),
      }),
    );

    return {
      outcome: 'refunded_no_backup',
      message: `Feeder ${currentHost.feeder_code} tripped and no hybrid backup was available. Rs ${refundedPkr.toFixed(2)} refunded.`,
      feeder: updatedFeeder,
      old_session: refundedOld ?? { ...session, status: 'refunded' },
      refunded_pkr: refundedPkr,
      delivered_host_payout_pkr: deliveredHostPayoutPkr,
      delivered_fee_pkr: deliveredFeePkr,
      logs,
    };
  }

  // Mark old session 'rerouted' with reroute_reason = 'feeder_outage'
  const reroutedOld = await repo.updateEscrowSession(session.id, {
    delivered_kwh: deliveredClamped,
    status: 'rerouted',
    reroute_reason: 'feeder_outage',
  });

  // Create new active session at the backup hybrid_storage host
  const remainingKwh = Math.max(
    0.25,
    Number((session.allocated_kwh - deliveredClamped).toFixed(2)),
  );
  const newEscrowTotalPkr = Number(
    (remainingKwh * chosenBackup.price_per_kwh_pkr).toFixed(2),
  );
  const newPlatformFeePkr = Number((newEscrowTotalPkr * 0.15).toFixed(2));
  const newPin = generateFourDigitPin();

  const newSession = await repo.insertEscrowSession({
    request_id: session.request_id,
    host_id: chosenBackup.id,
    unlock_pin: newPin,
    allocated_kwh: remainingKwh,
    delivered_kwh: 0,
    rate_pkr: chosenBackup.price_per_kwh_pkr,
    escrow_total_pkr: newEscrowTotalPkr,
    platform_fee_pkr: newPlatformFeePkr,
    status: 'active',
    reroute_reason: `Autonomous reroute from ${currentHost.host_name} (${currentHost.feeder_code} outage)`,
  });

  const backupFeeder =
    chosenBackup.feeder ?? (await repo.getFeederByCode(chosenBackup.feeder_code));
  const thermal = computeThermalCap({
    ratedMaxAmps: chosenBackup.max_safe_amps,
    ambientTempC: backupFeeder?.ambient_temp_c ?? 46,
  });

  const tRerouteLog = Date.now();
  logs.push(
    await repo.insertAgentLog({
      session_id: newSession.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: logs.length + 6,
      tool_called: 'trigger_autonomous_reroute',
      input_summary: `session=${session.id}, reason=feeder_outage -> backup=${chosenBackup.host_name}`,
      decision_output: {
        status: 'done',
        gemini_tool_invoked: rerouteToolCalled,
        old_session_id: session.id,
        old_status: 'rerouted',
        new_session_id: newSession.id,
        new_status: 'active',
        new_host_id: chosenBackup.id,
        new_pin: newPin,
        refunded_pkr: refundedPkr,
        delivered_host_payout_pkr: deliveredHostPayoutPkr,
        delivered_fee_pkr: deliveredFeePkr,
        reconciled_original_total_pkr: Number(
          (deliveredHostPayoutPkr + deliveredFeePkr + refundedPkr).toFixed(2),
        ),
      },
      latency_ms: Math.max(1, Date.now() - tFeeder),
    }),
  );

  // Generate localized voice brief for the new backup host + 4-digit PIN
  const tBrief = Date.now();
  const briefLang: VoltiBriefLanguage = payload.language ?? 'ur';
  const langInstruction =
    briefLang === 'en'
      ? 'Output ONLY clear, concise English.'
      : briefLang === 'roman'
        ? 'Output ONLY natural Pakistani Roman-Urdu using Latin letters.'
        : 'Output ONLY Urdu script.';
  let urduBrief: UrduBriefAudioPayload | null = null;
  try {
    urduBrief = await synthesizeUrduBrief(
      `Write 2 urgent, reassuring sentences telling the Pakistani EV rider their grid-tied charger lost utility power, Rs ${refundedPkr.toFixed(0)} was refunded, and Volti automatically re-booked them at hybrid backup host ${chosenBackup.host_name} (${chosenBackup.zone_area}) with new 4-digit Smart Socket PIN ${newPin.split('').join(' ')}. ${langInstruction}`,
      briefLang,
    );
    logs.push(
      await repo.insertAgentLog({
        session_id: newSession.id,
        agent_name: 'agent_3_escrow_guardian',
        step_order: logs.length + 6,
        tool_called: 'generate_urdu_voice_brief',
        input_summary: `new_session_id=${newSession.id}, language=${briefLang}`,
        decision_output: {
          status: 'done',
          language: briefLang,
          urdu_text: urduBrief.urdu_text,
          has_audio: Boolean(urduBrief.audio_base64),
          latency_from_reroute_ms: Date.now() - tRerouteLog,
        },
        latency_ms: Math.max(1, Date.now() - tBrief),
      }),
    );
  } catch {
    urduBrief = null;
  }

  return {
    outcome: 'rerouted',
    message: `Feeder ${currentHost.feeder_code} tripped on grid-tied host. Agent 3 refunded Rs ${refundedPkr.toFixed(2)} and autonomously re-booked ${chosenBackup.host_name} (Hybrid Storage) with PIN ${newPin}.`,
    feeder: updatedFeeder,
    old_session: reroutedOld ?? {
      ...session,
      delivered_kwh: deliveredClamped,
      status: 'rerouted',
      reroute_reason: 'feeder_outage',
    },
    new_session: newSession,
    backup_host: chosenBackup,
    backup_feeder: backupFeeder,
    refunded_pkr: refundedPkr,
    delivered_host_payout_pkr: deliveredHostPayoutPkr,
    delivered_fee_pkr: deliveredFeePkr,
    safe_max_amps: thermal.safe_max_amps,
    thermal_derated: thermal.thermal_derated,
    urdu_brief: urduBrief,
    logs,
  };
}
