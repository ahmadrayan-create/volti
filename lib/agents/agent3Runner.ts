import { PLATFORM_FEE_RATE, THERMAL_DERATING_THRESHOLD_C } from '../config.js';
import {
  GEMINI_REASONING_MODEL,
  GEMINI_TTS_MODEL,
  callGemini,
  isGeminiConfigured,
} from '../gemini/client.js';
import { getVoltiRepository } from '../supabaseClient.js';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../types.js';
import {
  AGENT_3_SYSTEM_PROMPT,
  generateUrduVoiceBriefDeclaration,
  issueSmartSocketPinDeclaration,
  lockEscrowSessionDeclaration,
  triggerAutonomousRerouteDeclaration,
} from './agent3_escrow_guardian.js';

export interface UrduBriefAudioPayload {
  language: 'en' | 'ur' | 'roman';
  urdu_text: string;
  roman_urdu_text: string;
  audio_base64: string | null;
  mime_type: string;
  has_audio: boolean;
  transcript_present: boolean;
}

export interface LockEscrowResult {
  session: EscrowSession;
  host: SolarHostWithFeeder;
  feeder: DiscoFeeder | null;
  thermal_derated: boolean;
  original_max_amps: number;
  safe_max_amps: number;
  thermal_reason: string | null;
  urdu_brief: UrduBriefAudioPayload;
}

export interface VerifyPinResult {
  outcome: 'activated' | 'invalid_pin' | 'earthing_fault_refunded';
  session: EscrowSession;
  host: SolarHostWithFeeder;
  message: string;
}

export interface CompleteSessionResult {
  session: EscrowSession;
  host_payout_pkr: number;
  platform_fee_pkr: number;
}

export class HostConflictError extends Error {
  statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'HostConflictError';
  }
}

export interface FeederOutageResult {
  outcome: 'rerouted' | 'hybrid_survived' | 'refunded_no_backup' | 'already_rerouted';
  old_session: EscrowSession;
  new_session?: EscrowSession;
  backup_host?: SolarHostWithFeeder;
  backup_feeder?: DiscoFeeder | null;
  feeder?: DiscoFeeder | null;
  prorated_delivered_pkr: number;
  refunded_pkr: number;
  safe_max_amps?: number;
  thermal_derated?: boolean;
  urdu_brief?: UrduBriefAudioPayload;
  message: string;
}

export interface HostFaultResult {
  session: EscrowSession;
  prorated_delivered_pkr: number;
  refunded_pkr: number;
  message: string;
}

function generateFourDigitPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

// Server-enforced hard thermal cap whenever ambient_temp_c >= THERMAL_DERATING_THRESHOLD_C
function computeThermalAmpCap(
  host: SolarHostWithFeeder,
  ambientTempC: number,
  batteryChemistry?: string,
): {
  thermal_derated: boolean;
  original_max_amps: number;
  safe_max_amps: number;
  thermal_reason: string | null;
} {
  const original = host.max_safe_amps;
  if (ambientTempC >= THERMAL_DERATING_THRESHOLD_C) {
    const cap = batteryChemistry === 'lead_acid' ? 8 : Math.min(original, 10);
    if (cap < original) {
      return {
        thermal_derated: true,
        original_max_amps: original,
        safe_max_amps: cap,
        thermal_reason: `${ambientTempC.toFixed(0)}°C ambient heat + ${batteryChemistry ?? 'EV'} battery curve: server-enforced derating from ${original}A to ${cap}A to prevent cell thermal runaway.`,
      };
    }
  }
  return {
    thermal_derated: false,
    original_max_amps: original,
    safe_max_amps: original,
    thermal_reason: null,
  };
}

async function synthesizeBriefAudio(
  urduText: string,
  romanText: string,
  language: 'en' | 'ur' | 'roman',
): Promise<UrduBriefAudioPayload> {
  let audio_base64: string | null = null;
  if (isGeminiConfigured()) {
    try {
      const resp = await callGemini({
        model: GEMINI_TTS_MODEL,
        userParts: [
          {
            role: 'user',
            parts: [
              {
                text: urduText,
                speechMetadata: {
                  style: 'Clear, calm EV micro-grid operator voice',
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
      audio_base64 =
        resp.response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ??
        null;
    } catch {
      audio_base64 = null;
    }
  }

  return {
    language,
    urdu_text: urduText,
    roman_urdu_text: romanText,
    audio_base64,
    mime_type: 'audio/wav',
    has_audio: Boolean(audio_base64),
    transcript_present: Boolean(urduText.trim()),
  };
}

async function runAgent3GeminiPlan(prompt: string): Promise<{
  gemini_live: boolean;
  latency_ms: number | null;
  tool_calls_executed: string[];
  summary: string | null;
}> {
  if (!isGeminiConfigured()) {
    return {
      gemini_live: false,
      latency_ms: null,
      tool_calls_executed: [],
      summary: null,
    };
  }
  try {
    const res = await callGemini({
      model: GEMINI_REASONING_MODEL,
      systemPrompt: `${AGENT_3_SYSTEM_PROMPT} Declare the appropriate tool call(s) and summarize the safety/settlement decision in one concise sentence.`,
      userParts: [{ text: prompt }],
      tools: [
        lockEscrowSessionDeclaration,
        issueSmartSocketPinDeclaration,
        triggerAutonomousRerouteDeclaration,
        generateUrduVoiceBriefDeclaration,
      ],
    });
    const calls = (res.response.functionCalls ?? []).map(
      (fc) => fc.name ?? 'agent3_tool',
    );
    return {
      gemini_live: true,
      latency_ms: res.latency_ms,
      tool_calls_executed: calls,
      summary: res.text || null,
    };
  } catch {
    return {
      gemini_live: false,
      latency_ms: null,
      tool_calls_executed: [],
      summary: null,
    };
  }
}

export async function runAgent3LockEscrow(payload: {
  request_id?: string;
  host_id: string;
  allocated_kwh: number;
  vehicle_model?: string;
  battery_chemistry?: string;
  ambient_temp_override?: number;
  language?: 'en' | 'ur' | 'roman';
}): Promise<{ result: LockEscrowResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const [hosts, existingSessions] = await Promise.all([
    repo.listSolarHosts(),
    repo.listEscrowSessions(),
  ]);
  const host = payload.host_id
    ? hosts.find((h) => h.id === payload.host_id)
    : hosts[0];
  if (!host) {
    throw new Error('Selected solar host not found');
  }

  const activeHostConflict = existingSessions.find(
    (s) =>
      s.host_id === host.id &&
      (s.status === 'reserved' || s.status === 'active'),
  );
  if (activeHostConflict) {
    throw new HostConflictError(
      `Host ${host.host_name} already has an active/reserved escrow session (${activeHostConflict.id}).`,
    );
  }

  // Server-enforced escrow math & thermal cap
  const allocatedKwh = Math.max(
    0.5,
    Number((payload.allocated_kwh || 1.85).toFixed(2)),
  );
  const escrowTotal = Number((allocatedKwh * host.price_per_kwh_pkr).toFixed(2));
  const platformFee = Number((escrowTotal * PLATFORM_FEE_RATE).toFixed(2));
  const unlockPin = generateFourDigitPin();

  const ambientTemp =
    payload.ambient_temp_override ?? host.feeder?.ambient_temp_c ?? 45;
  const thermal = computeThermalAmpCap(
    host,
    ambientTemp,
    payload.battery_chemistry,
  );

  const geminiPlan = await runAgent3GeminiPlan(
    `Lock escrow for host_id=${host.id} (${host.host_name}, ${host.inverter_type}), allocated_kwh=${allocatedKwh}, rate_pkr=${host.price_per_kwh_pkr}, ambient_temp_c=${ambientTemp}, server_enforced_safe_max_amps=${thermal.safe_max_amps}. Issue Smart Socket PIN.`,
  );

  const session = await repo.insertEscrowSession({
    request_id: payload.request_id ?? null,
    host_id: host.id,
    unlock_pin: unlockPin,
    allocated_kwh: allocatedKwh,
    delivered_kwh: 0,
    rate_pkr: host.price_per_kwh_pkr,
    escrow_total_pkr: escrowTotal,
    platform_fee_pkr: platformFee,
    status: 'reserved',
    reroute_reason: null,
  });

  const urduText = `ایسکرو محفوظ کر دیا گیا ہے۔ ${host.host_name} کے اسمارٹ ساکٹ کے لیے آپ کا پن کوڈ ${unlockPin.split('').join(' ')} ہے، کل رقم ${escrowTotal.toFixed(0)} روپے ہے۔`;
  const romanText = `Escrow lock ho gaya hai. ${host.host_name} ke smart socket ka PIN ${unlockPin} hai, total Rs ${escrowTotal.toFixed(0)} (${allocatedKwh.toFixed(2)} kWh).`;
  const brief = await synthesizeBriefAudio(
    urduText,
    romanText,
    payload.language ?? 'ur',
  );

  const latency_ms = geminiPlan.latency_ms ?? Math.max(1, Date.now() - t0);
  const lockLog = await repo.insertAgentLog({
    session_id: session.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'lock_escrow_session',
    input_summary: `host_id=${host.id}, kwh=${allocatedKwh}, ambient=${ambientTemp}C`,
    reasoning_summary: `Locked Rs ${escrowTotal.toFixed(2)} escrow (85% host / 15% Rs ${platformFee.toFixed(2)} platform) for ${allocatedKwh.toFixed(2)} kWh at ${host.host_name}.`,
    decision_output: {
      session_id: session.id,
      host_id: host.id,
      escrow_total_pkr: escrowTotal,
      platform_fee_pkr: platformFee,
      thermal_derated: thermal.thermal_derated,
      safe_max_amps: thermal.safe_max_amps,
      gemini_live: geminiPlan.gemini_live,
      gemini_mode: geminiPlan.gemini_live ? 'live' : 'fallback',
      model: geminiPlan.gemini_live
        ? GEMINI_REASONING_MODEL
        : 'deterministic_fallback',
      tool_calls_executed: geminiPlan.tool_calls_executed,
    },
    latency_ms,
  });

  const pinLog = await repo.insertAgentLog({
    session_id: session.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'issue_smart_socket_pin',
    input_summary: `session_id=${session.id}`,
    reasoning_summary: `Issued 4-digit smart socket PIN ${unlockPin} for ${host.host_name} (${thermal.safe_max_amps}A cap).`,
    decision_output: {
      session_id: session.id,
      unlock_pin: unlockPin,
      safe_max_amps: thermal.safe_max_amps,
      gemini_live: geminiPlan.gemini_live,
    },
    latency_ms: 1,
  });

  return {
    result: {
      session,
      host,
      feeder: host.feeder ?? null,
      ...thermal,
      urdu_brief: brief,
    },
    logs: [lockLog, pinLog],
  };
}

export async function runAgent3VerifyPin(payload: {
  session_id: string;
  pin: string;
}): Promise<{ result: VerifyPinResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const session = await repo.getEscrowSessionById(payload.session_id);
  if (!session) {
    throw new Error('Escrow session not found');
  }
  const hosts = await repo.listSolarHosts();
  const host = hosts.find((h) => h.id === session.host_id) ?? hosts[0];
  if (!host) {
    throw new Error('Host not found for escrow session');
  }

  if (payload.pin.trim() !== session.unlock_pin) {
    const log = await repo.insertAgentLog({
      session_id: session.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 3,
      tool_called: 'issue_smart_socket_pin',
      reasoning_summary: `PIN mismatch on Smart Socket relay — kept escrow locked in reserved state.`,
      decision_output: { outcome: 'invalid_pin', session_id: session.id },
      latency_ms: Math.max(1, Date.now() - t0),
    });
    return {
      result: {
        outcome: 'invalid_pin',
        session,
        host,
        message: 'Incorrect 4-digit PIN — Smart Socket relay stays locked.',
      },
      logs: [log],
    };
  }

  // Server-enforced earthing safety verification before energizing relay
  if (!host.earthing_verified) {
    const refunded =
      (await repo.updateEscrowSession(session.id, {
        status: 'refunded',
        delivered_kwh: 0,
        reroute_reason: 'Pre-charge earthing check failed — full escrow refunded',
      })) ?? { ...session, status: 'refunded' };

    const log = await repo.insertAgentLog({
      session_id: session.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 3,
      tool_called: 'trigger_autonomous_reroute',
      reasoning_summary: `Earthing safety verification failed at ${host.host_name}; aborted relay and refunded Rs ${session.escrow_total_pkr.toFixed(2)}.`,
      decision_output: {
        outcome: 'earthing_fault_refunded',
        session_id: refunded.id,
        refunded_pkr: session.escrow_total_pkr,
      },
      latency_ms: Math.max(1, Date.now() - t0),
    });

    return {
      result: {
        outcome: 'earthing_fault_refunded',
        session: refunded,
        host,
        message:
          'Earthing / breaker continuity fault detected before relay engagement — full escrow refunded.',
      },
      logs: [log],
    };
  }

  const active =
    (await repo.updateEscrowSession(session.id, { status: 'active' })) ?? {
      ...session,
      status: 'active',
    };

  const log = await repo.insertAgentLog({
    session_id: active.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'issue_smart_socket_pin',
    reasoning_summary: `PIN ${session.unlock_pin} verified and earthing check passed — Smart Socket relay energized (${host.host_name}).`,
    decision_output: { outcome: 'activated', session_id: active.id },
    latency_ms: Math.max(1, Date.now() - t0),
  });

  return {
    result: {
      outcome: 'activated',
      session: active,
      host,
      message: 'PIN verified — Smart Socket relay energized.',
    },
    logs: [log],
  };
}

export async function runAgent3CompleteSession(payload: {
  session_id: string;
}): Promise<{ result: CompleteSessionResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const session = await repo.getEscrowSessionById(payload.session_id);
  if (!session) {
    throw new Error('Escrow session not found');
  }

  const completed =
    (await repo.updateEscrowSession(session.id, {
      status: 'completed',
      delivered_kwh: session.allocated_kwh,
    })) ?? {
      ...session,
      status: 'completed',
      delivered_kwh: session.allocated_kwh,
    };

  const hostPayout = Number(
    (completed.escrow_total_pkr - completed.platform_fee_pkr).toFixed(2),
  );

  const log = await repo.insertAgentLog({
    session_id: completed.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'lock_escrow_session',
    reasoning_summary: `Session ${completed.id.slice(0, 8)} completed (${completed.allocated_kwh.toFixed(2)} kWh). Released Rs ${hostPayout.toFixed(2)} to host and Rs ${completed.platform_fee_pkr.toFixed(2)} platform fee.`,
    decision_output: {
      session_id: completed.id,
      status: 'completed',
      host_payout_pkr: hostPayout,
      platform_fee_pkr: completed.platform_fee_pkr,
    },
    latency_ms: Math.max(1, Date.now() - t0),
  });

  return {
    result: {
      session: completed,
      host_payout_pkr: hostPayout,
      platform_fee_pkr: completed.platform_fee_pkr,
    },
    logs: [log],
  };
}

export async function runAgent3FeederOutage(payload: {
  session_id: string;
  delivered_kwh: number;
  language?: 'en' | 'ur' | 'roman';
}): Promise<{ result: FeederOutageResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const oldSession = await repo.getEscrowSessionById(payload.session_id);
  if (!oldSession) {
    throw new Error('Active escrow session not found');
  }

  const hosts = await repo.listSolarHosts();
  const currentHost = hosts.find((h) => h.id === oldSession.host_id);
  if (!currentHost) {
    throw new Error('Current host not found');
  }

  // IDEMPOTENCY GUARD: a session already 'rerouted' (or non-active) is never rerouted again.
  if (oldSession.status !== 'active') {
    return {
      result: {
        outcome: 'already_rerouted',
        old_session: oldSession,
        feeder: currentHost.feeder ?? null,
        prorated_delivered_pkr: 0,
        refunded_pkr: 0,
        message: `Session ${oldSession.id} is already '${oldSession.status}' and will not be rerouted again.`,
      },
      logs: [],
    };
  }

  const updatedFeeder = await repo.updateFeederStatus(
    currentHost.feeder_code,
    'scheduled_outage',
  );

  const delivered = Math.max(
    0.16,
    Math.min(
      Number((oldSession.allocated_kwh - 0.25).toFixed(2)),
      Number((payload.delivered_kwh || 0.42).toFixed(2)),
    ),
  );
  const proratedDeliveredPkr = Number((delivered * oldSession.rate_pkr).toFixed(2));
  const refundedPkr = Number(
    Math.max(0, oldSession.escrow_total_pkr - proratedDeliveredPkr).toFixed(2),
  );

  // SERVER-ENFORCED GUARDRAIL 1: Hybrid-storage hosts ride through outages via battery islanding!
  if (currentHost.inverter_type === 'hybrid_storage') {
    const geminiPlan = await runAgent3GeminiPlan(
      `Feeder ${currentHost.feeder_code} tripped on hybrid_storage host ${currentHost.host_name} (${currentHost.battery_backup_kwh} kWh backup). Confirm islanding continuity with zero reroute needed.`,
    );
    const log = await repo.insertAgentLog({
      session_id: oldSession.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 3,
      tool_called: 'trigger_autonomous_reroute',
      input_summary: `session=${oldSession.id}, host_type=hybrid_storage`,
      reasoning_summary: `Feeder ${currentHost.feeder_code} tripped, but ${currentHost.host_name} has ${currentHost.battery_backup_kwh} kWh hybrid LFP storage — seamlessly islanded with zero charging interruption.`,
      decision_output: {
        outcome: 'hybrid_survived',
        session_id: oldSession.id,
        feeder_code: currentHost.feeder_code,
        gemini_live: geminiPlan.gemini_live,
        gemini_mode: geminiPlan.gemini_live ? 'live' : 'fallback',
      },
      latency_ms: geminiPlan.latency_ms ?? Math.max(1, Date.now() - t0),
    });

    return {
      result: {
        outcome: 'hybrid_survived',
        old_session: oldSession,
        feeder: updatedFeeder,
        prorated_delivered_pkr: proratedDeliveredPkr,
        refunded_pkr: 0,
        message: `${currentHost.feeder_code} feeder dropped, but ${currentHost.host_name} switched to hybrid battery islanding without interruption.`,
      },
      logs: [log],
    };
  }

  const reroutedOld =
    (await repo.updateEscrowSession(oldSession.id, {
      status: 'rerouted',
      delivered_kwh: delivered,
      reroute_reason: `${currentHost.feeder_code} load-shedding outage mid-session on grid-tied inverter`,
    })) ?? {
      ...oldSession,
      status: 'rerouted',
      delivered_kwh: delivered,
    };

  // SERVER-ENFORCED GUARDRAIL 2: Only select verified, available hybrid_storage backup hosts
  const backupHost =
    hosts.find(
      (h) =>
        h.id !== currentHost.id &&
        h.is_available &&
        h.earthing_verified &&
        h.inverter_type === 'hybrid_storage' &&
        h.city === currentHost.city,
    ) ??
    hosts.find(
      (h) =>
        h.id !== currentHost.id &&
        h.is_available &&
        h.earthing_verified &&
        h.inverter_type === 'hybrid_storage',
    );

  if (!backupHost) {
    const refundedOld =
      (await repo.updateEscrowSession(oldSession.id, {
        status: 'refunded',
        delivered_kwh: delivered,
        reroute_reason: `${currentHost.feeder_code} outage and no viable backup host available`,
      })) ?? { ...reroutedOld, status: 'refunded' };

    const log = await repo.insertAgentLog({
      session_id: refundedOld.id,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 3,
      tool_called: 'trigger_autonomous_reroute',
      reasoning_summary: `Feeder ${currentHost.feeder_code} tripped with no backup host available; prorated Rs ${proratedDeliveredPkr.toFixed(2)} and refunded Rs ${refundedPkr.toFixed(2)}.`,
      decision_output: {
        outcome: 'refunded_no_backup',
        refunded_pkr: refundedPkr,
      },
      latency_ms: Math.max(1, Date.now() - t0),
    });

    return {
      result: {
        outcome: 'refunded_no_backup',
        old_session: refundedOld,
        feeder: updatedFeeder,
        prorated_delivered_pkr: proratedDeliveredPkr,
        refunded_pkr: refundedPkr,
        message:
          'Feeder outage fired and no backup hybrid host was free — remaining escrow refunded.',
      },
      logs: [log],
    };
  }

  const remainingKwh = Math.max(
    0.6,
    Number((oldSession.allocated_kwh - delivered).toFixed(2)),
  );
  const newEscrowTotal = Number(
    (remainingKwh * backupHost.price_per_kwh_pkr).toFixed(2),
  );
  const newPlatformFee = Number((newEscrowTotal * PLATFORM_FEE_RATE).toFixed(2));
  const backupPin = generateFourDigitPin();

  // SERVER-ENFORCED GUARDRAIL 3: Thermal cap on backup host
  const thermal = computeThermalAmpCap(
    backupHost,
    backupHost.feeder?.ambient_temp_c ?? 46,
    'lithium_ion',
  );

  const geminiPlan = await runAgent3GeminiPlan(
    `Feeder ${currentHost.feeder_code} failed mid-charge on grid_tied host ${currentHost.host_name}. Prorated Rs ${proratedDeliveredPkr.toFixed(2)}, refunded Rs ${refundedPkr.toFixed(2)}. Rerouting ${remainingKwh.toFixed(2)} kWh to hybrid_storage host ${backupHost.host_name} with safe_max_amps=${thermal.safe_max_amps}A. Call trigger_autonomous_reroute, issue_smart_socket_pin, and generate_urdu_voice_brief.`,
  );

  const newSession = await repo.insertEscrowSession({
    request_id: oldSession.request_id,
    host_id: backupHost.id,
    unlock_pin: backupPin,
    allocated_kwh: remainingKwh,
    delivered_kwh: 0,
    rate_pkr: backupHost.price_per_kwh_pkr,
    escrow_total_pkr: newEscrowTotal,
    platform_fee_pkr: newPlatformFee,
    status: 'active',
    reroute_reason: `Autonomous reroute from ${currentHost.host_name} (${currentHost.feeder_code} outage)`,
  });

  const urduText = `فیڈر ${currentHost.feeder_code} بند ہونے پر وولٹی نے آپ کی چارجنگ خودکار طور پر ${backupHost.host_name} پر منتقل کر دی ہے۔ نیا پن کوڈ ${backupPin.split('').join(' ')} ہے، باقی ${remainingKwh.toFixed(2)} یونٹ وہاں مکمل ہوں گے۔`;
  const romanText = `${currentHost.feeder_code} outage ke baad VOLTI ne aap ko ${backupHost.host_name} (Hybrid Backup) par reroute kar diya hai. Naya PIN ${backupPin} hai.`;
  const brief = await synthesizeBriefAudio(
    urduText,
    romanText,
    payload.language ?? 'ur',
  );

  const latency_ms = geminiPlan.latency_ms ?? Math.max(1, Date.now() - t0);
  const rerouteLog = await repo.insertAgentLog({
    session_id: newSession.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'trigger_autonomous_reroute',
    input_summary: `old_session=${oldSession.id}, feeder=${currentHost.feeder_code}`,
    reasoning_summary: `Feeder ${currentHost.feeder_code} failed mid-charge after ${delivered.toFixed(2)} kWh (Rs ${proratedDeliveredPkr.toFixed(2)} settled, Rs ${refundedPkr.toFixed(2)} refunded). Auto-rerouted to hybrid backup ${backupHost.host_name} with PIN ${backupPin}.`,
    decision_output: {
      outcome: 'rerouted',
      old_session_id: reroutedOld.id,
      new_session_id: newSession.id,
      backup_host_id: backupHost.id,
      new_pin: backupPin,
      prorated_delivered_pkr: proratedDeliveredPkr,
      refunded_pkr: refundedPkr,
      safe_max_amps: thermal.safe_max_amps,
      gemini_live: geminiPlan.gemini_live,
      gemini_mode: geminiPlan.gemini_live ? 'live' : 'fallback',
      model: geminiPlan.gemini_live
        ? GEMINI_REASONING_MODEL
        : 'deterministic_fallback',
      tool_calls_executed: geminiPlan.tool_calls_executed,
    },
    latency_ms,
  });

  const pinLog = await repo.insertAgentLog({
    session_id: newSession.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'issue_smart_socket_pin',
    reasoning_summary: `Issued backup Smart Socket PIN ${backupPin} for ${backupHost.host_name} (${thermal.safe_max_amps}A cap).`,
    decision_output: {
      session_id: newSession.id,
      unlock_pin: backupPin,
      safe_max_amps: thermal.safe_max_amps,
    },
    latency_ms: 1,
  });

  const briefLog = await repo.insertAgentLog({
    session_id: newSession.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'generate_urdu_voice_brief',
    reasoning_summary: `Generated bilingual reroute brief for backup PIN ${backupPin}.`,
    decision_output: {
      urdu_text: brief.urdu_text,
      roman_urdu_text: brief.roman_urdu_text,
      has_audio: brief.has_audio,
      transcript_present: brief.transcript_present,
      gemini_live: brief.has_audio,
      gemini_mode: brief.has_audio ? 'live' : 'fallback',
    },
    latency_ms: 1,
  });

  return {
    result: {
      outcome: 'rerouted',
      old_session: reroutedOld,
      new_session: newSession,
      backup_host: backupHost,
      backup_feeder: backupHost.feeder ?? null,
      feeder: updatedFeeder,
      prorated_delivered_pkr: proratedDeliveredPkr,
      refunded_pkr: refundedPkr,
      safe_max_amps: thermal.safe_max_amps,
      thermal_derated: thermal.thermal_derated,
      urdu_brief: brief,
      message: `${currentHost.feeder_code} outage triggered autonomous reroute to ${backupHost.host_name} with backup PIN ${backupPin}.`,
    },
    logs: [rerouteLog, pinLog, briefLog],
  };
}

export async function runAgent3HostFault(payload: {
  session_id: string;
  delivered_kwh: number;
}): Promise<{ result: HostFaultResult; logs: AgentExecutionLog[] }> {
  const t0 = Date.now();
  const repo = getVoltiRepository();
  const session = await repo.getEscrowSessionById(payload.session_id);
  if (!session) {
    throw new Error('Escrow session not found');
  }

  const delivered = Math.max(
    0,
    Math.min(session.allocated_kwh, Number((payload.delivered_kwh || 0).toFixed(2))),
  );
  const prorated = Number((delivered * session.rate_pkr).toFixed(2));
  const refunded = Number(
    Math.max(0, session.escrow_total_pkr - prorated).toFixed(2),
  );

  const updated =
    (await repo.updateEscrowSession(session.id, {
      status: 'refunded',
      delivered_kwh: delivered,
      reroute_reason:
        'Host earthing / breaker thermal trip mid-session — prorated refund issued',
    })) ?? {
      ...session,
      status: 'refunded',
      delivered_kwh: delivered,
    };

  const log = await repo.insertAgentLog({
    session_id: updated.id,
    agent_name: 'agent_3_escrow_guardian',
    step_order: 3,
    tool_called: 'trigger_autonomous_reroute',
    reasoning_summary: `Host breaker fault tripped relay safely; settled Rs ${prorated.toFixed(2)} for ${delivered.toFixed(2)} kWh delivered and refunded Rs ${refunded.toFixed(2)}.`,
    decision_output: {
      session_id: updated.id,
      status: 'refunded',
      prorated_delivered_pkr: prorated,
      refunded_pkr: refunded,
    },
    latency_ms: Math.max(1, Date.now() - t0),
  });

  return {
    result: {
      session: updated,
      prorated_delivered_pkr: prorated,
      refunded_pkr: refunded,
      message: `Host breaker fault handled safely: Rs ${prorated.toFixed(2)} settled, Rs ${refunded.toFixed(2)} refunded.`,
    },
    logs: [log],
  };
}
