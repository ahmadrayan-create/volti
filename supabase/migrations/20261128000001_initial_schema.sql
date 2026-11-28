-- VOLTI: Autonomous Solar-to-EV Energy & Micro-Grid Broker
-- Migration 001: Core 5-table relational schema (Supabase PostgreSQL)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. DISCO Feeders (MEPCO / LESCO / IESCO grid status & heat telemetry)
CREATE TABLE IF NOT EXISTS disco_feeders (
  feeder_code TEXT PRIMARY KEY,
  disco_name TEXT NOT NULL CHECK (disco_name IN ('MEPCO', 'LESCO', 'IESCO')),
  zone_name TEXT NOT NULL,
  current_status TEXT NOT NULL CHECK (current_status IN ('online', 'outage', 'voltage_sag')),
  next_outage_start TIMESTAMPTZ,
  next_outage_end TIMESTAMPTZ,
  ambient_temp_c DOUBLE PRECISION NOT NULL
);

-- 2. Solar Hosts (Rooftop & Campus Smart Socket outlets)
CREATE TABLE IF NOT EXISTS solar_hosts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_name TEXT NOT NULL,
  city TEXT NOT NULL,
  zone_area TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  feeder_code TEXT NOT NULL REFERENCES disco_feeders(feeder_code) ON UPDATE CASCADE,
  inverter_type TEXT NOT NULL CHECK (inverter_type IN ('hybrid_storage', 'grid_tied')),
  solar_surplus_kw DOUBLE PRECISION NOT NULL CHECK (solar_surplus_kw >= 0),
  price_per_kwh_pkr DOUBLE PRECISION NOT NULL CHECK (price_per_kwh_pkr > 0),
  connector_types TEXT[] NOT NULL,
  earthing_verified BOOLEAN NOT NULL DEFAULT false,
  max_safe_amps DOUBLE PRECISION NOT NULL CHECK (max_safe_amps > 0),
  is_available BOOLEAN NOT NULL DEFAULT true
);

-- 3. Rider Requests (Multimodal Vision & Urdu/Roman-Urdu Triage Output)
CREATE TABLE IF NOT EXISTS rider_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_name TEXT NOT NULL,
  vehicle_model TEXT NOT NULL,
  battery_chemistry TEXT NOT NULL,
  detected_soc_pct DOUBLE PRECISION NOT NULL CHECK (detected_soc_pct >= 0 AND detected_soc_pct <= 100),
  urgency_level TEXT NOT NULL CHECK (urgency_level IN ('critical', 'standard', 'scheduled')),
  origin_zone TEXT NOT NULL,
  destination_zone TEXT NOT NULL,
  raw_urdu_transcript TEXT NOT NULL,
  vision_notes TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Escrow Sessions (Smart Socket PIN, Metering, 15% Fee & Autonomous Rerouting)
CREATE TABLE IF NOT EXISTS escrow_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES rider_requests(id) ON DELETE CASCADE,
  host_id UUID NOT NULL REFERENCES solar_hosts(id) ON DELETE RESTRICT,
  unlock_pin TEXT NOT NULL CHECK (char_length(unlock_pin) = 4),
  allocated_kwh DOUBLE PRECISION NOT NULL CHECK (allocated_kwh > 0),
  delivered_kwh DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (delivered_kwh >= 0),
  rate_pkr DOUBLE PRECISION NOT NULL CHECK (rate_pkr > 0),
  escrow_total_pkr DOUBLE PRECISION NOT NULL CHECK (escrow_total_pkr >= 0),
  platform_fee_pkr DOUBLE PRECISION NOT NULL CHECK (platform_fee_pkr >= 0),
  status TEXT NOT NULL CHECK (status IN ('reserved', 'active', 'completed', 'rerouted', 'refunded')),
  reroute_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Agent Execution Logs (Judge-Facing Mission Control Telemetry & Audit Trail)
CREATE TABLE IF NOT EXISTS agent_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID,
  agent_name TEXT NOT NULL,
  step_order INT NOT NULL,
  tool_called TEXT NOT NULL,
  input_summary TEXT NOT NULL,
  decision_output JSONB NOT NULL,
  latency_ms INT NOT NULL CHECK (latency_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_solar_hosts_feeder_code ON solar_hosts(feeder_code);
CREATE INDEX IF NOT EXISTS idx_solar_hosts_zone_area ON solar_hosts(zone_area);
CREATE INDEX IF NOT EXISTS idx_escrow_sessions_request_id ON escrow_sessions(request_id);
CREATE INDEX IF NOT EXISTS idx_escrow_sessions_host_id ON escrow_sessions(host_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_session_id ON agent_execution_logs(session_id, step_order);
