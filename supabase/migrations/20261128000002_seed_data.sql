-- VOLTI: Autonomous Solar-to-EV Energy & Micro-Grid Broker
-- Migration 002: Realistic Seed Data (Air University Multan, Lahore & Islamabad)
-- Note: rider_requests, escrow_sessions, and agent_execution_logs remain empty initially.

-- 1. Seed 4 DISCO Feeders (PKT = UTC+5)
INSERT INTO disco_feeders (
  feeder_code,
  disco_name,
  zone_name,
  current_status,
  next_outage_start,
  next_outage_end,
  ambient_temp_c
) VALUES
  (
    'MEPCO-F14',
    'MEPCO',
    'Air University & Bosan Road, Multan',
    'online',
    (CURRENT_DATE + TIME '14:00:00') AT TIME ZONE 'Asia/Karachi',
    (CURRENT_DATE + TIME '17:00:00') AT TIME ZONE 'Asia/Karachi',
    46.0
  ),
  (
    'MEPCO-F08',
    'MEPCO',
    'Gulgasht & Buch Villas, Multan',
    'outage',
    (CURRENT_DATE + TIME '12:00:00') AT TIME ZONE 'Asia/Karachi',
    (CURRENT_DATE + TIME '15:00:00') AT TIME ZONE 'Asia/Karachi',
    45.2
  ),
  (
    'LESCO-F22',
    'LESCO',
    'Johar Town & Model Town, Lahore',
    'online',
    (CURRENT_DATE + TIME '18:00:00') AT TIME ZONE 'Asia/Karachi',
    (CURRENT_DATE + TIME '20:00:00') AT TIME ZONE 'Asia/Karachi',
    41.5
  ),
  (
    'IESCO-F05',
    'IESCO',
    'Sector G-11 & F-10, Islamabad',
    'voltage_sag',
    (CURRENT_DATE + TIME '16:30:00') AT TIME ZONE 'Asia/Karachi',
    (CURRENT_DATE + TIME '18:30:00') AT TIME ZONE 'Asia/Karachi',
    37.0
  )
ON CONFLICT (feeder_code) DO UPDATE SET
  disco_name = EXCLUDED.disco_name,
  zone_name = EXCLUDED.zone_name,
  current_status = EXCLUDED.current_status,
  next_outage_start = EXCLUDED.next_outage_start,
  next_outage_end = EXCLUDED.next_outage_end,
  ambient_temp_c = EXCLUDED.ambient_temp_c;

-- 2. Seed 8 Solar Hosts (6 Multan around Air University + 1 Lahore + 1 Islamabad)
INSERT INTO solar_hosts (
  id,
  host_name,
  city,
  zone_area,
  lat,
  lng,
  feeder_code,
  inverter_type,
  solar_surplus_kw,
  price_per_kwh_pkr,
  connector_types,
  earthing_verified,
  max_safe_amps,
  is_available
) VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'AU Multan Gate 1 Engineering Solar Bay',
    'Multan',
    'Gate 1',
    30.2584,
    71.4981,
    'MEPCO-F14',
    'hybrid_storage',
    8.5,
    24.0,
    ARRAY['3pin_15a', 'type2'],
    true,
    16.0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Solar Villa #04 — Gate 2 Residence',
    'Multan',
    'Gate 2',
    30.2602,
    71.5008,
    'MEPCO-F14',
    'hybrid_storage',
    5.2,
    26.0,
    ARRAY['3pin_15a'],
    true,
    15.0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Bosan Road Al-Noor Solar Mart',
    'Multan',
    'Bosan Road',
    30.2465,
    71.4872,
    'MEPCO-F14',
    'grid_tied',
    6.8,
    22.0,
    ARRAY['3pin_15a'],
    true,
    14.0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'Gulgasht Colony Roof Array #11',
    'Multan',
    'Gulgasht',
    30.2238,
    71.4719,
    'MEPCO-F08',
    'grid_tied',
    4.5,
    23.0,
    ARRAY['3pin_15a'],
    true,
    12.0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'Buch Villas Hybrid Micro-Hub',
    'Multan',
    'Buch Villas',
    30.2791,
    71.5245,
    'MEPCO-F08',
    'hybrid_storage',
    9.2,
    28.0,
    ARRAY['3pin_15a', 'type2'],
    true,
    20.0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111106',
    'Northern Bypass Logistics Solar Point',
    'Multan',
    'Northern Bypass',
    30.2912,
    71.5110,
    'MEPCO-F14',
    'grid_tied',
    7.4,
    25.0,
    ARRAY['3pin_15a', 'type2'],
    false,
    13.0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111107',
    'Johar Town Green Roof #19',
    'Lahore',
    'Johar Town',
    31.4697,
    74.2728,
    'LESCO-F22',
    'hybrid_storage',
    6.4,
    29.0,
    ARRAY['3pin_15a', 'type2'],
    true,
    16.0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111108',
    'Sector G-11 Solar Carport',
    'Islamabad',
    'Sector G-11',
    33.6685,
    72.9964,
    'IESCO-F05',
    'grid_tied',
    5.8,
    32.0,
    ARRAY['type2', '3pin_15a'],
    true,
    16.0,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  host_name = EXCLUDED.host_name,
  city = EXCLUDED.city,
  zone_area = EXCLUDED.zone_area,
  feeder_code = EXCLUDED.feeder_code,
  inverter_type = EXCLUDED.inverter_type,
  solar_surplus_kw = EXCLUDED.solar_surplus_kw,
  price_per_kwh_pkr = EXCLUDED.price_per_kwh_pkr,
  connector_types = EXCLUDED.connector_types,
  earthing_verified = EXCLUDED.earthing_verified,
  max_safe_amps = EXCLUDED.max_safe_amps,
  is_available = EXCLUDED.is_available;
