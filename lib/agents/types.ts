import type { FunctionDeclaration } from '@google/genai';

export type AgentName =
  | 'agent_0_orchestrator'
  | 'agent_1_vision_voice'
  | 'agent_2_arbitrage'
  | 'agent_3_escrow_guardian';

export type AgentStepStatus = 'idle' | 'running' | 'done' | 'error';

export interface AgentDescriptor {
  name: AgentName;
  stepOrder: number;
  title: string;
  role: string;
  tools: string[];
}

export interface AgentToolDefinition {
  name: string;
  description: string;
  declaration: FunctionDeclaration;
}

export interface AgentDefinition<TInput = unknown, TOutput = unknown> {
  name: AgentName;
  displayName: string;
  layer: string;
  model: string;
  systemPrompt: string;
  tools: AgentToolDefinition[];
  outputSchemaDescription: string;
  _phantom?: { input?: TInput; output?: TOutput };
}

export interface Agent0Input {
  session_id?: string | null;
  rider_name: string;
  vehicle_model: string;
  origin_zone: string;
}

export interface Agent0Output {
  step_order: number;
  agent_name: AgentName;
  status: 'running' | 'done' | 'error';
  summary: string;
  latency_ms: number;
  confidence?: number;
}

export interface Agent1Input {
  image_base64?: string;
  audio_or_text: string;
  rider_zone?: string;
}

export interface Agent1Output {
  detected_soc_pct: number;
  battery_chemistry: string;
  urgency_level: string;
  origin_zone: string;
  destination_zone: string;
  raw_urdu_transcript: string;
  vision_notes: string;
  connector_type: string;
  confidence: number;
}

export interface Agent2Input {
  origin_zone: string;
  connector_type: string;
  needed_kwh: number;
}

export interface Agent2Output {
  ranked_hosts: { host_id: string; score: number; reason: string }[];
  selected_host_id: string;
}

export interface Agent3Input {
  active_session_id?: string | null;
  host_id: string;
  allocated_kwh: number;
  rate_pkr: number;
  ambient_temp_c: number;
  feeder_outage_event?: boolean;
}

export interface Agent3Output {
  session_id: string;
  status: 'reserved' | 'active' | 'completed' | 'rerouted' | 'refunded';
  unlock_pin: string;
  safe_max_amps: number;
  escrow_total_pkr: number;
}

export interface AgentResult<TOutput> {
  agent_name: AgentName;
  status: 'done' | 'error';
  latency_ms: number;
  stubbed: boolean;
  tool_calls_planned: string[];
  output: TOutput;
  log_id: string;
}
