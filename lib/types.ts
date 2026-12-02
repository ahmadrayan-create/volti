export type InverterType = 'hybrid_storage' | 'grid_tied';
export type ConnectorType = '3pin_15a' | 'type2';
export type FeederStatus = 'online' | 'scheduled_outage' | 'voltage_sag';
export type BatteryChemistry = 'lithium_ion' | 'lead_acid' | 'lfp';
export type UrgencyLevel = 'low' | 'medium' | 'critical';
export type EscrowStatus =
  | 'reserved'
  | 'active'
  | 'completed'
  | 'rerouted'
  | 'refunded';

export interface DiscoFeeder {
  feeder_code: string;
  disco_name: string;
  zone_name: string;
  current_status: FeederStatus;
  outage_window_start: string | null;
  outage_window_end: string | null;
  ambient_temp_c: number;
  updated_at: string;
  fallback?: boolean;
}

export interface SolarHost {
  id: string;
  host_name: string;
  zone_area: string;
  city: string;
  lat: number;
  lng: number;
  inverter_type: InverterType;
  connector_type: ConnectorType;
  solar_surplus_kw: number;
  battery_backup_kwh: number;
  price_per_kwh_pkr: number;
  max_safe_amps: number;
  earthing_verified: boolean;
  is_available: boolean;
  feeder_code: string;
  created_at: string;
  fallback?: boolean;
}

export interface SolarHostWithFeeder extends SolarHost {
  feeder?: DiscoFeeder | null;
}

export interface RiderRequest {
  id: string;
  rider_name: string;
  vehicle_model: string;
  battery_chemistry: string;
  detected_soc_pct: number;
  urgency_level: UrgencyLevel;
  origin_zone: string;
  destination_zone: string;
  raw_urdu_transcript: string;
  vision_notes: string;
  created_at: string;
  fallback?: boolean;
}

export interface EscrowSession {
  id: string;
  request_id: string | null;
  host_id: string;
  unlock_pin: string;
  allocated_kwh: number;
  delivered_kwh: number;
  rate_pkr: number;
  escrow_total_pkr: number;
  platform_fee_pkr: number;
  status: EscrowStatus;
  reroute_reason: string | null;
  created_at: string;
  updated_at: string;
  fallback?: boolean;
}

export interface AgentExecutionLog {
  id: string;
  session_id: string | null;
  agent_name: string;
  step_order: number;
  tool_called: string;
  input_summary?: string;
  reasoning_summary?: string;
  decision_output: Record<string, unknown>;
  latency_ms: number;
  created_at: string;
  fallback?: boolean;
}
