import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  RiderRequest,
  SolarHost,
  SolarHostWithFeeder,
} from './types.js';

function formatKarachiIsoOffset(minutesFromNow: number): string {
  const pktOffsetMs = 5 * 60 * 60 * 1000;
  const pktTarget = new Date(Date.now() + minutesFromNow * 60_000 + pktOffsetMs);
  const year = pktTarget.getUTCFullYear();
  const month = String(pktTarget.getUTCMonth() + 1).padStart(2, '0');
  const day = String(pktTarget.getUTCDate()).padStart(2, '0');
  const hour = String(pktTarget.getUTCHours()).padStart(2, '0');
  const minute = String(pktTarget.getUTCMinutes()).padStart(2, '0');
  const second = String(pktTarget.getUTCSeconds()).padStart(2, '0');
  return `${year}-${month}-${day}T${hour}:${minute}:${second}+05:00`;
}

export function computeMepcoF14OutageWindow(baseMs = Date.now()): {
  outage_window_start: string;
  outage_window_end: string;
} {
  const deltaMin = Math.round((baseMs - Date.now()) / 60_000);
  return {
    outage_window_start: formatKarachiIsoOffset(deltaMin + 15),
    outage_window_end: formatKarachiIsoOffset(deltaMin + 135),
  };
}

function isoOffsetMinutes(minutesFromNow: number): string {
  return new Date(Date.now() + minutesFromNow * 60_000).toISOString();
}

export const SEED_DISCO_FEEDERS: DiscoFeeder[] = [
  {
    feeder_code: 'MEPCO-F11',
    disco_name: 'MEPCO',
    zone_name: 'Air University & New Multan Campus Corridor',
    current_status: 'online',
    outage_window_start: null,
    outage_window_end: null,
    ambient_temp_c: 45.2,
    updated_at: new Date().toISOString(),
  },
  {
    feeder_code: 'MEPCO-F14',
    disco_name: 'MEPCO',
    zone_name: 'Bosan Road & Gate 2 Residential Sector',
    current_status: 'online',
    ...computeMepcoF14OutageWindow(),
    ambient_temp_c: 46.1,
    updated_at: new Date().toISOString(),
  },
  {
    feeder_code: 'MEPCO-F09',
    disco_name: 'MEPCO',
    zone_name: 'Gulgasht Colony Commercial Block',
    current_status: 'voltage_sag',
    outage_window_start: isoOffsetMinutes(55),
    outage_window_end: isoOffsetMinutes(175),
    ambient_temp_c: 44.8,
    updated_at: new Date().toISOString(),
  },
  {
    feeder_code: 'MEPCO-F22',
    disco_name: 'MEPCO',
    zone_name: 'Buch Villas Southern Bypass',
    current_status: 'online',
    outage_window_start: null,
    outage_window_end: null,
    ambient_temp_c: 44.0,
    updated_at: new Date().toISOString(),
  },
  {
    feeder_code: 'LESCO-L04',
    disco_name: 'LESCO',
    zone_name: 'DHA Phase 5 Lahore',
    current_status: 'online',
    outage_window_start: null,
    outage_window_end: null,
    ambient_temp_c: 41.5,
    updated_at: new Date().toISOString(),
  },
  {
    feeder_code: 'IESCO-I08',
    disco_name: 'IESCO',
    zone_name: 'F-10 Markaz Islamabad',
    current_status: 'online',
    outage_window_start: null,
    outage_window_end: null,
    ambient_temp_c: 37.8,
    updated_at: new Date().toISOString(),
  },
];

export const SEED_SOLAR_HOSTS: SolarHost[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    host_name: 'Air University Multan — Hybrid Solar Bay #1',
    zone_area: 'Air University Multan',
    city: 'Multan',
    lat: 30.2584,
    lng: 71.4988,
    inverter_type: 'hybrid_storage',
    connector_type: '3pin_15a',
    solar_surplus_kw: 7.4,
    battery_backup_kwh: 15.0,
    price_per_kwh_pkr: 25,
    max_safe_amps: 15,
    earthing_verified: true,
    is_available: true,
    feeder_code: 'MEPCO-F11',
    created_at: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    host_name: 'Solar Villa #04 — Gate 2 Residence',
    zone_area: 'Gate 2',
    city: 'Multan',
    lat: 30.2512,
    lng: 71.5036,
    inverter_type: 'hybrid_storage',
    connector_type: '3pin_15a',
    solar_surplus_kw: 5.8,
    battery_backup_kwh: 12.5,
    price_per_kwh_pkr: 26,
    max_safe_amps: 15,
    earthing_verified: true,
    is_available: true,
    feeder_code: 'MEPCO-F14',
    created_at: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    host_name: 'Bosan Road Al-Noor Solar Mart',
    zone_area: 'Bosan Road',
    city: 'Multan',
    lat: 30.2441,
    lng: 71.4912,
    inverter_type: 'grid_tied',
    connector_type: '3pin_15a',
    solar_surplus_kw: 6.2,
    battery_backup_kwh: 0,
    price_per_kwh_pkr: 22,
    max_safe_amps: 14,
    earthing_verified: true,
    is_available: true,
    feeder_code: 'MEPCO-F14',
    created_at: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    host_name: 'Gulgasht Colony Rooftop Node',
    zone_area: 'Gulgasht',
    city: 'Multan',
    lat: 30.2248,
    lng: 71.4829,
    inverter_type: 'hybrid_storage',
    connector_type: '3pin_15a',
    solar_surplus_kw: 5.1,
    battery_backup_kwh: 10.0,
    price_per_kwh_pkr: 27,
    max_safe_amps: 16,
    earthing_verified: true,
    is_available: true,
    feeder_code: 'MEPCO-F09',
    created_at: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    host_name: 'Buch Villas Solar Carport',
    zone_area: 'Buch Villas',
    city: 'Multan',
    lat: 30.2682,
    lng: 71.5318,
    inverter_type: 'hybrid_storage',
    connector_type: 'type2',
    solar_surplus_kw: 11.2,
    battery_backup_kwh: 20.0,
    price_per_kwh_pkr: 28,
    max_safe_amps: 32,
    earthing_verified: true,
    is_available: true,
    feeder_code: 'MEPCO-F22',
    created_at: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111106',
    host_name: 'Cantt Station Solar Kiosk',
    zone_area: 'Multan Cantt',
    city: 'Multan',
    lat: 30.1945,
    lng: 71.4388,
    inverter_type: 'grid_tied',
    connector_type: '3pin_15a',
    solar_surplus_kw: 4.5,
    battery_backup_kwh: 0,
    price_per_kwh_pkr: 24,
    max_safe_amps: 12,
    earthing_verified: false,
    is_available: true,
    feeder_code: 'MEPCO-F14',
    created_at: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111107',
    host_name: 'DHA Phase 5 Lahore Micro-Grid',
    zone_area: 'DHA Phase 5',
    city: 'Lahore',
    lat: 31.4622,
    lng: 74.4126,
    inverter_type: 'hybrid_storage',
    connector_type: '3pin_15a',
    solar_surplus_kw: 8.6,
    battery_backup_kwh: 15.0,
    price_per_kwh_pkr: 29,
    max_safe_amps: 16,
    earthing_verified: true,
    is_available: true,
    feeder_code: 'LESCO-L04',
    created_at: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111108',
    host_name: 'F-10 Markaz Islamabad Node',
    zone_area: 'F-10 Markaz',
    city: 'Islamabad',
    lat: 33.6941,
    lng: 73.0129,
    inverter_type: 'hybrid_storage',
    connector_type: 'type2',
    solar_surplus_kw: 10.4,
    battery_backup_kwh: 18.0,
    price_per_kwh_pkr: 30,
    max_safe_amps: 32,
    earthing_verified: true,
    is_available: true,
    feeder_code: 'IESCO-I08',
    created_at: new Date().toISOString(),
  },
];

export const SEED_RIDER_REQUESTS: RiderRequest[] = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    rider_name: 'Usman Tariq (Campus Commuter)',
    vehicle_model: 'E-Bike',
    battery_chemistry: 'lithium_ion',
    detected_soc_pct: 19,
    urgency_level: 'critical',
    origin_zone: 'Air University Multan',
    destination_zone: 'Bosan Road',
    raw_urdu_transcript:
      'Air University se Bosan Road jana hai, battery 19% reh gayi hai',
    vision_notes: 'Dashboard shows 19% SoC under bright Multan afternoon sun.',
    created_at: isoOffsetMinutes(-180),
  },
];

export const SEED_ESCROW_SESSIONS: EscrowSession[] = [
  {
    id: '33333333-3333-4333-8333-333333333301',
    request_id: '22222222-2222-4222-8222-222222222201',
    host_id: '11111111-1111-4111-8111-111111111101',
    unlock_pin: '4829',
    allocated_kwh: 2.4,
    delivered_kwh: 2.4,
    rate_pkr: 25,
    escrow_total_pkr: 60,
    platform_fee_pkr: 9,
    status: 'completed',
    reroute_reason: null,
    created_at: isoOffsetMinutes(-175),
    updated_at: isoOffsetMinutes(-150),
  },
  {
    id: '33333333-3333-4333-8333-333333333302',
    request_id: '22222222-2222-4222-8222-222222222201',
    host_id: '11111111-1111-4111-8111-111111111102',
    unlock_pin: '7391',
    allocated_kwh: 3.1,
    delivered_kwh: 3.1,
    rate_pkr: 26,
    escrow_total_pkr: 80.6,
    platform_fee_pkr: 12.09,
    status: 'completed',
    reroute_reason: null,
    created_at: isoOffsetMinutes(-95),
    updated_at: isoOffsetMinutes(-70),
  },
];

export const SEED_AGENT_LOGS: AgentExecutionLog[] = [];

export function getMockSolarHostsWithFeeders(): SolarHostWithFeeder[] {
  const feederMap = new Map(SEED_DISCO_FEEDERS.map((f) => [f.feeder_code, f]));
  return SEED_SOLAR_HOSTS.map((h) => ({
    ...h,
    feeder: feederMap.get(h.feeder_code) ?? null,
  }));
}
