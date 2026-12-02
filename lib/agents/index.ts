import { THERMAL_DERATING_THRESHOLD_C } from '../config.js';
import { getVoltiRepository } from '../supabaseClient.js';
import { agent0Orchestrator } from './agent0_orchestrator.js';
import { agent1VisionVoice } from './agent1_vision_voice.js';
import { agent2Arbitrage } from './agent2_arbitrage.js';
import { agent3EscrowGuardian } from './agent3_escrow_guardian.js';
import type {
  Agent0Input,
  Agent0Output,
  Agent1Input,
  Agent1Output,
  Agent2Input,
  Agent2Output,
  Agent3Input,
  Agent3Output,
  AgentDefinition,
  AgentName,
  AgentResult,
} from './types.js';

export * from './types.js';
export {
  agent0Orchestrator,
  agent1VisionVoice,
  agent2Arbitrage,
  agent3EscrowGuardian,
};

export const AGENT_REGISTRY: Record<AgentName, AgentDefinition<unknown, unknown>> = {
  agent_0_orchestrator: agent0Orchestrator as AgentDefinition<unknown, unknown>,
  agent_1_vision_voice: agent1VisionVoice as AgentDefinition<unknown, unknown>,
  agent_2_arbitrage: agent2Arbitrage as AgentDefinition<unknown, unknown>,
  agent_3_escrow_guardian: agent3EscrowGuardian as AgentDefinition<unknown, unknown>,
};

export const ORDERED_AGENTS: AgentDefinition<unknown, unknown>[] = [
  agent0Orchestrator as AgentDefinition<unknown, unknown>,
  agent1VisionVoice as AgentDefinition<unknown, unknown>,
  agent2Arbitrage as AgentDefinition<unknown, unknown>,
  agent3EscrowGuardian as AgentDefinition<unknown, unknown>,
];

export type AgentInputMap = {
  agent_0_orchestrator: Agent0Input;
  agent_1_vision_voice: Agent1Input;
  agent_2_arbitrage: Agent2Input;
  agent_3_escrow_guardian: Agent3Input;
};

export type AgentOutputMap = {
  agent_0_orchestrator: Agent0Output;
  agent_1_vision_voice: Agent1Output;
  agent_2_arbitrage: Agent2Output;
  agent_3_escrow_guardian: Agent3Output;
};

/**
 * Isolated stubbed invocation interface for Prompt 1.
 * Real Gemini SDK calls (`@google/genai`) and live DB mutations are wired in Prompts 2–4.
 * Calling `callAgent()` today validates the agent definition, returns a schema-compliant
 * stub output, and records an auditable trace entry in `agent_execution_logs`.
 */
export async function callAgent<K extends AgentName>(
  agentName: K,
  input: AgentInputMap[K],
): Promise<AgentResult<AgentOutputMap[K]>> {
  const startedAt = Date.now();
  const definition = AGENT_REGISTRY[agentName];
  if (!definition) {
    throw new Error(`Unknown VOLTI agent: ${String(agentName)}`);
  }

  let output: AgentOutputMap[K];
  let sessionId: string | null = null;
  let stepOrder = 0;

  switch (agentName) {
    case 'agent_0_orchestrator': {
      const payload = input as Agent0Input;
      sessionId = payload.session_id ?? null;
      stepOrder = 0;
      output = {
        step_order: 1,
        agent_name: 'agent_0_orchestrator',
        status: 'done',
        summary: `Stubbed orchestration envelope ready for ${payload.rider_name} (${payload.vehicle_model}) in ${payload.origin_zone}.`,
        latency_ms: 1,
        confidence: 1,
      } as AgentOutputMap[K];
      break;
    }
    case 'agent_1_vision_voice': {
      const payload = input as Agent1Input;
      stepOrder = 1;
      output = {
        detected_soc_pct: 16,
        battery_chemistry: 'lithium_ion',
        urgency_level: 'critical',
        origin_zone: payload.rider_zone || 'Air University Multan',
        destination_zone: 'Bosan Road',
        raw_urdu_transcript: payload.audio_or_text,
        vision_notes:
          'Stubbed Prompt 1 triage output — Gemini Multimodal Vision & Urdu ASR wiring occurs in Prompt 2.',
        connector_type: '3pin_15a',
        confidence: 0.92,
      } as AgentOutputMap[K];
      break;
    }
    case 'agent_2_arbitrage': {
      const payload = input as Agent2Input;
      stepOrder = 2;
      const hosts = await getVoltiRepository().listSolarHosts();
      const hybrid = hosts.find((h) => h.inverter_type === 'hybrid_storage') ?? hosts[0];
      output = {
        ranked_hosts: hosts.slice(0, 3).map((h, idx) => ({
          host_id: h.id,
          score: Number((95 - idx * 12).toFixed(1)),
          reason:
            h.inverter_type === 'hybrid_storage'
              ? `Hybrid solar+battery host in ${h.zone_area} immune to ${h.feeder_code} outage window at Rs ${h.price_per_kwh_pkr}/kWh.`
              : `Grid-tied host in ${h.zone_area} at Rs ${h.price_per_kwh_pkr}/kWh (subject to ${h.feeder_code} feeder schedule).`,
        })),
        selected_host_id: hybrid?.id ?? '11111111-1111-4111-8111-111111111102',
      } as AgentOutputMap[K];
      void payload;
      break;
    }
    case 'agent_3_escrow_guardian': {
      const payload = input as Agent3Input;
      sessionId = payload.active_session_id ?? crypto.randomUUID();
      stepOrder = 3;
      const safeMaxAmps = payload.ambient_temp_c >= THERMAL_DERATING_THRESHOLD_C ? 10 : 15;
      output = {
        session_id: sessionId,
        status: payload.feeder_outage_event ? 'rerouted' : 'reserved',
        unlock_pin: '4829',
        safe_max_amps: safeMaxAmps,
        escrow_total_pkr: Number((payload.allocated_kwh * payload.rate_pkr).toFixed(2)),
      } as AgentOutputMap[K];
      break;
    }
  }

  const latency_ms = Math.max(1, Date.now() - startedAt);
  const log = await getVoltiRepository().insertAgentLog({
    session_id: sessionId,
    agent_name: agentName,
    step_order: stepOrder,
    tool_called: definition.tools[0]?.name ?? 'stub_invocation',
    input_summary: JSON.stringify(input).slice(0, 280),
    decision_output: output as unknown as Record<string, unknown>,
    latency_ms,
  });

  return {
    agent_name: agentName,
    status: 'done',
    latency_ms,
    stubbed: true,
    tool_calls_planned: definition.tools.map((t) => t.name),
    output,
    log_id: log.id,
  };
}
