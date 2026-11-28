import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  RiderRequest,
  SolarHost,
  SolarHostWithFeeder,
} from './types';

function pktTodayAt(hour: number, minute = 0): string {
  const now = new Date();
  // PKT is UTC+05:00. Build an ISO timestamp corresponding to today in PKT.
  const pktOffsetMs = 5 * 60 * 60 * 1000;
  const pktNow = new Date(now.getTime() + pktOffsetMs);
  const year = pktNow.getUTCFullYear();
  const month = String(pktNow.getUTCMonth() + 1).padStart(2, '0');
  const day = String(pktNow.getUTCDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${year}-${month}-${day}T${hh}:${mm}:00+05:00`).toISOString();
}

export const SEED_DISCO_FEEDERS: DiscoFeeder[] = [
  {
    feeder_code: 'MEPCO-F14',
    disco_name: 'MEPCO',
    zone_name: 'Air University & Bosan Road, Multan',
    current_status: 'online',
    next_outage_start: pktTodayAt(14, 0),
    next_outage_end: pktTodayAt(17, 0),
    ambient_temp_c: 46.0,
  },
  {
    feeder_code: 'MEPCO-F08',
    disco_name: 'MEPCO',
    zone_name: 'Gulgasht & Buch Villas, Multan',
    current_status: 'outage',
    next_outage_start: pktTodayAt(12, 0),
    next_outage_end: pktTodayAt(15, 0),
    ambient_temp_c: 45.2,
  },
  {
    feeder_code: 'LESCO-F22',
    disco_name: 'LESCO',
    zone_name: 'Johar Town & Model Town, Lahore',
    current_status: 'online',
    next_outage_start: pktTodayAt(18, 0),
    next_outage_end: pktTodayAt(20, 0),
    ambient_temp_c: 41.5,
  },
  {
    feeder_code: 'IESCO-F05',
    disco_name: 'IESCO',
    zone_name: 'Sector G-11 & F-10, Islamabad',
    current_status: 'voltage_sag',
    next_outage_start: pktTodayAt(16, 30),
    next_outage_end: pktTodayAt(18, 30),
    ambient_temp_c: 37.0,
  },
];

export const SEED_SOLAR_HOSTS: SolarHost[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    host_name: 'AU Multan Gate 1 Engineering Solar Bay',
    city: 'Multan',
    zone_area: 'Gate 1',
    lat: 30.2584,
    lng: 71.4981,
    feeder_code: 'MEPCO-F14',
    inverter_type: 'hybrid_storage',
    solar_surplus_kw: 8.5,
    price_per_kwh_pkr: 24.0,
    connector_types: ['3pin_15a', 'type2'],
    earthing_verified: true,
    max_safe_amps: 16.0,
    is_available: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    host_name: 'Solar Villa #04 — Gate 2 Residence',
    city: 'Multan',
    zone_area: 'Gate 2',
    lat: 30.2602,
    lng: 71.5008,
    feeder_code: 'MEPCO-F14',
    inverter_type: 'hybrid_storage',
    solar_surplus_kw: 5.2,
    price_per_kwh_pkr: 26.0,
    connector_types: ['3pin_15a'],
    earthing_verified: true,
    max_safe_amps: 15.0,
    is_available: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    host_name: 'Bosan Road Al-Noor Solar Mart',
    city: 'Multan',
    zone_area: 'Bosan Road',
    lat: 30.2465,
    lng: 71.4872,
    feeder_code: 'MEPCO-F14',
    inverter_type: 'grid_tied',
    solar_surplus_kw: 6.8,
    price_per_kwh_pkr: 22.0,
    connector_types: ['3pin_15a'],
    earthing_verified: true,
    max_safe_amps: 14.0,
    is_available: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    host_name: 'Gulgasht Colony Roof Array #11',
    city: 'Multan',
    zone_area: 'Gulgasht',
    lat: 30.2238,
    lng: 71.4719,
    feeder_code: 'MEPCO-F08',
    inverter_type: 'grid_tied',
    solar_surplus_kw: 4.5,
    price_per_kwh_pkr: 23.0,
    connector_types: ['3pin_15a'],
    earthing_verified: true,
    max_safe_amps: 12.0,
    is_available: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    host_name: 'Buch Villas Hybrid Micro-Hub',
    city: 'Multan',
    zone_area: 'Buch Villas',
    lat: 30.2791,
    lng: 71.5245,
    feeder_code: 'MEPCO-F08',
    inverter_type: 'hybrid_storage',
    solar_surplus_kw: 9.2,
    price_per_kwh_pkr: 28.0,
    connector_types: ['3pin_15a', 'type2'],
    earthing_verified: true,
    max_safe_amps: 20.0,
    is_available: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111106',
    host_name: 'Northern Bypass Logistics Solar Point',
    city: 'Multan',
    zone_area: 'Northern Bypass',
    lat: 30.2912,
    lng: 71.511,
    feeder_code: 'MEPCO-F14',
    inverter_type: 'grid_tied',
    solar_surplus_kw: 7.4,
    price_per_kwh_pkr: 25.0,
    connector_types: ['3pin_15a', 'type2'],
    earthing_verified: false,
    max_safe_amps: 13.0,
    is_available: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111107',
    host_name: 'Johar Town Green Roof #19',
    city: 'Lahore',
    zone_area: 'Johar Town',
    lat: 31.4697,
    lng: 74.2728,
    feeder_code: 'LESCO-F22',
    inverter_type: 'hybrid_storage',
    solar_surplus_kw: 6.4,
    price_per_kwh_pkr: 29.0,
    connector_types: ['3pin_15a', 'type2'],
    earthing_verified: true,
    max_safe_amps: 16.0,
    is_available: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111108',
    host_name: 'Sector G-11 Solar Carport',
    city: 'Islamabad',
    zone_area: 'Sector G-11',
    lat: 33.6685,
    lng: 72.9964,
    feeder_code: 'IESCO-F05',
    inverter_type: 'grid_tied',
    solar_surplus_kw: 5.8,
    price_per_kwh_pkr: 32.0,
    connector_types: ['type2', '3pin_15a'],
    earthing_verified: true,
    max_safe_amps: 16.0,
    is_available: true,
  },
];

// Leave rider_requests, escrow_sessions, and agent_execution_logs EMPTY initially
export interface InMemoryVoltiStore {
  disco_feeders: DiscoFeeder[];
  solar_hosts: SolarHost[];
  rider_requests: RiderRequest[];
  escrow_sessions: EscrowSession[];
  agent_execution_logs: AgentExecutionLog[];
}

export const mockStore: InMemoryVoltiStore = {
  disco_feeders: SEED_DISCO_FEEDERS.map((f) => ({ ...f })),
  solar_hosts: SEED_SOLAR_HOSTS.map((h) => ({ ...h, connector_types: [...h.connector_types] })),
  rider_requests: [],
  escrow_sessions: [],
  agent_execution_logs: [],
};

export function getMockSolarHostsWithFeeders(): SolarHostWithFeeder[] {
  const feederMap = new Map(mockStore.disco_feeders.map((f) => [f.feeder_code, f]));
  return mockStore.solar_hosts.map((host) => ({
    ...host,
    feeder: feederMap.get(host.feeder_code),
  }));
}

export function appendMockAgentLog(
  log: Omit<AgentExecutionLog, 'id' | 'created_at'> & { id?: string; created_at?: string },
): AgentExecutionLog {
  const entry: AgentExecutionLog = {
    id: log.id ?? crypto.randomUUID(),
    session_id: log.session_id,
    agent_name: log.agent_name,
    step_order: log.step_order,
    tool_called: log.tool_called,
    input_summary: log.input_summary,
    decision_output: log.decision_output,
    latency_ms: log.latency_ms,
    created_at: log.created_at ?? new Date().toISOString(),
  };
  mockStore.agent_execution_logs.push(entry);
  return entry;
}

export function appendMockRiderRequest(
  req: Omit<RiderRequest, 'id' | 'created_at'> & { id?: string; created_at?: string },
): RiderRequest {
  const entry: RiderRequest = {
    id: req.id ?? crypto.randomUUID(),
    rider_name: req.rider_name,
    vehicle_model: req.vehicle_model,
    battery_chemistry: req.battery_chemistry,
    detected_soc_pct: req.detected_soc_pct,
    urgency_level: req.urgency_level,
    origin_zone: req.origin_zone,
    destination_zone: req.destination_zone,
    raw_urdu_transcript: req.raw_urdu_transcript,
    vision_notes: req.vision_notes,
    created_at: req.created_at ?? new Date().toISOString(),
  };
  mockStore.rider_requests.push(entry);
  return entry;
}

export function appendMockEscrowSession(
  session: Omit<EscrowSession, 'id' | 'created_at'> & { id?: string; created_at?: string },
): EscrowSession {
  const entry: EscrowSession = {
    id: session.id ?? crypto.randomUUID(),
    request_id: session.request_id,
    host_id: session.host_id,
    unlock_pin: session.unlock_pin,
    allocated_kwh: session.allocated_kwh,
    delivered_kwh: session.delivered_kwh,
    rate_pkr: session.rate_pkr,
    escrow_total_pkr: session.escrow_total_pkr,
    platform_fee_pkr: session.platform_fee_pkr,
    status: session.status,
    reroute_reason: session.reroute_reason,
    created_at: session.created_at ?? new Date().toISOString(),
  };
  mockStore.escrow_sessions.push(entry);
  return entry;
}

export function updateMockEscrowSession(
  id: string,
  patch: Partial<EscrowSession>,
): EscrowSession | null {
  const idx = mockStore.escrow_sessions.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  mockStore.escrow_sessions[idx] = {
    ...mockStore.escrow_sessions[idx],
    ...patch,
  };
  return mockStore.escrow_sessions[idx];
}

export function updateMockFeederStatus(
  feederCode: string,
  currentStatus: DiscoFeeder['current_status'],
): DiscoFeeder | null {
  const idx = mockStore.disco_feeders.findIndex(
    (f) => f.feeder_code === feederCode,
  );
  if (idx === -1) return null;
  mockStore.disco_feeders[idx] = {
    ...mockStore.disco_feeders[idx],
    current_status: currentStatus,
  };
  return mockStore.disco_feeders[idx];
}

export function updateMockSolarHost(
  hostId: string,
  patch: Partial<Pick<SolarHost, 'is_available' | 'price_per_kwh_pkr'>>,
): SolarHostWithFeeder | null {
  const idx = mockStore.solar_hosts.findIndex((h) => h.id === hostId);
  if (idx === -1) return null;
  mockStore.solar_hosts[idx] = {
    ...mockStore.solar_hosts[idx],
    ...patch,
  };
  const updated = mockStore.solar_hosts[idx];
  const feeder = mockStore.disco_feeders.find(
    (f) => f.feeder_code === updated.feeder_code,
  );
  return { ...updated, feeder };
}
