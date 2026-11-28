export type DiscoName = 'MEPCO' | 'LESCO' | 'IESCO';
export type FeederStatus = 'online' | 'outage' | 'voltage_sag';
export type InverterType = 'hybrid_storage' | 'grid_tied';
export type UrgencyLevel = 'critical' | 'standard' | 'scheduled';
export type EscrowStatus = 'reserved' | 'active' | 'completed' | 'rerouted' | 'refunded';
export type ConnectorType = '3pin_15a' | 'type2';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type DiscoFeeder = {
  feeder_code: string;
  disco_name: DiscoName;
  zone_name: string;
  current_status: FeederStatus;
  next_outage_start: string | null;
  next_outage_end: string | null;
  ambient_temp_c: number;
};

export type SolarHost = {
  id: string;
  host_name: string;
  city: string;
  zone_area: string;
  lat: number;
  lng: number;
  feeder_code: string;
  inverter_type: InverterType;
  solar_surplus_kw: number;
  price_per_kwh_pkr: number;
  connector_types: ConnectorType[];
  earthing_verified: boolean;
  max_safe_amps: number;
  is_available: boolean;
};

export type SolarHostWithFeeder = SolarHost & {
  feeder?: DiscoFeeder;
};

export type RiderRequest = {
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
};

export type EscrowSession = {
  id: string;
  request_id: string;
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
};

export type AgentExecutionLog = {
  id: string;
  session_id: string | null;
  agent_name: string;
  step_order: number;
  tool_called: string;
  input_summary: string;
  decision_output: Record<string, unknown>;
  latency_ms: number;
  created_at: string;
};

export type VoltiDatabase = {
  public: {
    Tables: {
      disco_feeders: {
        Row: DiscoFeeder;
        Insert: DiscoFeeder;
        Update: Partial<DiscoFeeder>;
        Relationships: [];
      };
      solar_hosts: {
        Row: SolarHost;
        Insert: Omit<SolarHost, 'id'> & { id?: string };
        Update: Partial<SolarHost>;
        Relationships: [];
      };
      rider_requests: {
        Row: RiderRequest;
        Insert: Omit<RiderRequest, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<RiderRequest>;
        Relationships: [];
      };
      escrow_sessions: {
        Row: EscrowSession;
        Insert: Omit<EscrowSession, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<EscrowSession>;
        Relationships: [];
      };
      agent_execution_logs: {
        Row: AgentExecutionLog;
        Insert: Omit<AgentExecutionLog, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<AgentExecutionLog>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
