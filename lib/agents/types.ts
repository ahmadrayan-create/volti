import type { FunctionDeclaration } from '@google/genai';
import type {
  ConnectorType,
  DiscoFeeder,
  EscrowStatus,
  SolarHost,
  UrgencyLevel,
} from '../types';

export type AgentName =
  | 'agent_0_orchestrator'
  | 'agent_1_vision_voice'
  | 'agent_2_arbitrage'
  | 'agent_3_escrow_guardian';

export type AgentStepStatus = 'idle' | 'running' | 'done' | 'error';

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
  /** Type markers for isolated compile-time & runtime validation */
  _inputShape?: TInput;
  _outputShape?: TOutput;
}

export interface AgentResult<TOutput = Record<string, unknown>> {
  agent_name: AgentName;
  status: AgentStepStatus;
  latency_ms: number;
  stubbed: boolean;
  tool_calls_planned: string[];
  output: TOutput;
  log_id?: string;
}

// --- Agent 0: Mission Control Orchestrator ---

export interface Agent0Input {
  request_id?: string;
  session_id?: string | null;
  rider_name: string;
  vehicle_model: string;
  image_base64?: string;
  audio_or_text: string;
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

// --- Agent 1: Vision & Urdu Voice Triage Agent ---

export interface Agent1Input {
  rider_name: string;
  vehicle_model: string;
  image_base64?: string;
  audio_or_text: string;
  rider_zone: string;
}

export interface ParseDashboardVisionOutput {
  soc_pct: number;
  battery_chemistry: 'lithium_ion' | 'lead_acid';
  connector_type: ConnectorType;
  swelling_detected: boolean;
  heat_risk: 'low' | 'moderate' | 'high';
  confidence: number;
}

export interface TranscribeUrduIntentOutput {
  destination_zone: string;
  origin_zone: string;
  urgency_phrase: string;
  language_detected: 'urdu' | 'roman_urdu' | 'english';
}

export interface EstimateRemainingRangeOutput {
  range_km: number;
  safe_max_amps: number;
}

export interface Agent1Output {
  detected_soc_pct: number;
  battery_chemistry: 'lithium_ion' | 'lead_acid';
  urgency_level: UrgencyLevel;
  origin_zone: string;
  destination_zone: string;
  raw_urdu_transcript: string;
  vision_notes: string;
  connector_type?: ConnectorType;
  confidence?: number;
}

// --- Agent 2: Grid, Solar & Tariff Arbitrage Planner ---

export interface Agent2Input {
  triage_profile: Agent1Output;
  connector_type: ConnectorType;
  current_timestamp: string;
  ambient_temp_c: number;
}

export interface CalculateNetArbitrageScoreOutput {
  score: number;
  rider_savings_pct: number;
  host_gain_pct_vs_nepra: number;
  reason: string;
}

export interface RankedHostCandidate {
  host_id: string;
  score: number;
  reason: string;
}

export interface Agent2Output {
  ranked_hosts: RankedHostCandidate[];
  selected_host_id: string;
}

export interface Agent2ToolOutputs {
  nearby_hosts: SolarHost[];
  feeder_schedule: DiscoFeeder;
  arbitrage_score: CalculateNetArbitrageScoreOutput;
}

// --- Agent 3: Escrow Broker, Safety & Re-Route Guardian ---

export interface Agent3Input {
  request_id: string;
  selected_host_id: string;
  allocated_kwh: number;
  rate_pkr: number;
  ambient_temp_c: number;
  feeder_outage_event?: boolean;
  active_session_id?: string;
}

export interface Agent3Output {
  session_id: string;
  status: EscrowStatus;
  unlock_pin: string;
  safe_max_amps: number;
  escrow_total_pkr: number;
}
