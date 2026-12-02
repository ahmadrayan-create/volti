import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  SEED_AGENT_LOGS,
  SEED_DISCO_FEEDERS,
  SEED_ESCROW_SESSIONS,
  SEED_RIDER_REQUESTS,
  SEED_SOLAR_HOSTS,
  computeMepcoF14OutageWindow,
} from './mockData.js';
import type {
  AgentExecutionLog,
  ConnectorType,
  DiscoFeeder,
  EscrowSession,
  FeederStatus,
  RiderRequest,
  SolarHost,
  SolarHostWithFeeder,
  UrgencyLevel,
} from './types.js';

export interface TableCounts {
  solar_hosts: number;
  disco_feeders: number;
  rider_requests: number;
  escrow_sessions: number;
  agent_execution_logs: number;
}

export interface SupabaseHealthStatus {
  supabase: 'live' | 'fallback';
  supabase_error?: string;
  tables: TableCounts;
}

export interface VoltiRepository {
  mode: 'supabase' | 'in_memory_fallback';
  listSolarHosts: () => Promise<SolarHostWithFeeder[]>;
  updateSolarHost: (
    hostId: string,
    patch: Partial<Pick<SolarHost, 'is_available' | 'price_per_kwh_pkr'>>,
  ) => Promise<SolarHostWithFeeder | null>;
  listFeeders: () => Promise<DiscoFeeder[]>;
  updateFeederStatus: (
    feederCode: string,
    status: FeederStatus,
  ) => Promise<DiscoFeeder | null>;
  listRiderRequests: () => Promise<RiderRequest[]>;
  insertRiderRequest: (
    req: Omit<RiderRequest, 'id' | 'created_at'>,
  ) => Promise<RiderRequest>;
  listEscrowSessions: () => Promise<EscrowSession[]>;
  getEscrowSessionById: (id: string) => Promise<EscrowSession | null>;
  insertEscrowSession: (
    sess: Omit<EscrowSession, 'id' | 'created_at' | 'updated_at'>,
  ) => Promise<EscrowSession>;
  updateEscrowSession: (
    id: string,
    patch: Partial<
      Pick<EscrowSession, 'status' | 'delivered_kwh' | 'reroute_reason'>
    >,
  ) => Promise<EscrowSession | null>;
  listAgentLogs: (sessionId?: string) => Promise<AgentExecutionLog[]>;
  insertAgentLog: (
    log: Omit<AgentExecutionLog, 'id' | 'created_at'>,
  ) => Promise<AgentExecutionLog>;
}

const mockStore = {
  solar_hosts: SEED_SOLAR_HOSTS.map((h) => ({ ...h })),
  disco_feeders: SEED_DISCO_FEEDERS.map((f) => ({ ...f })),
  rider_requests: SEED_RIDER_REQUESTS.map((r) => ({ ...r })),
  escrow_sessions: SEED_ESCROW_SESSIONS.map((s) => ({ ...s })),
  agent_execution_logs: SEED_AGENT_LOGS.map((l) => ({ ...l })),
};

let cachedSupabase: SupabaseClient | null = null;
let cachedSupabaseUrl: string | null = null;
let cachedSupabaseKey: string | null = null;
let lastSupabaseError: string | null = null;

function getSupabaseCredentials(): { url: string | null; key: string | null } {
  const url = process.env.SUPABASE_URL?.trim() || null;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  return { url, key };
}

function getSupabase(): SupabaseClient | null {
  const { url, key } = getSupabaseCredentials();
  if (!url || !key) {
    cachedSupabase = null;
    cachedSupabaseUrl = null;
    cachedSupabaseKey = null;
    return null;
  }
  if (!cachedSupabase || cachedSupabaseUrl !== url || cachedSupabaseKey !== key) {
    cachedSupabaseUrl = url;
    cachedSupabaseKey = key;
    cachedSupabase = createClient(url, key, {
      auth: { persistSession: false },
    });
  }
  return cachedSupabase;
}

export function getRepositoryStatus(): {
  mode: 'supabase' | 'in_memory_fallback';
  fallback_active: boolean;
  fallback_reason: string | null;
} {
  const { url, key } = getSupabaseCredentials();
  if (!url || !key) {
    return {
      mode: 'in_memory_fallback',
      fallback_active: true,
      fallback_reason:
        'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set — using local demo store.',
    };
  }
  if (lastSupabaseError) {
    return {
      mode: 'in_memory_fallback',
      fallback_active: true,
      fallback_reason: lastSupabaseError,
    };
  }
  return {
    mode: 'supabase',
    fallback_active: false,
    fallback_reason: null,
  };
}

function mapFeederFromDb(row: Record<string, unknown>): DiscoFeeder {
  const rawStatus = String(row.current_status ?? 'online');
  const current_status: FeederStatus =
    rawStatus === 'outage' || rawStatus === 'scheduled_outage'
      ? 'scheduled_outage'
      : rawStatus === 'voltage_sag'
        ? 'voltage_sag'
        : 'online';

  return {
    feeder_code: String(row.feeder_code ?? ''),
    disco_name: (row.disco_name as DiscoFeeder['disco_name']) ?? 'MEPCO',
    zone_name: String(row.zone_name ?? ''),
    current_status,
    outage_window_start:
      (row.next_outage_start as string | null | undefined) ??
      (row.outage_window_start as string | null | undefined) ??
      null,
    outage_window_end:
      (row.next_outage_end as string | null | undefined) ??
      (row.outage_window_end as string | null | undefined) ??
      null,
    ambient_temp_c: Number(row.ambient_temp_c ?? 45),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapFeederStatusToDb(status: FeederStatus): 'online' | 'outage' | 'voltage_sag' {
  if (status === 'scheduled_outage') return 'outage';
  if (status === 'voltage_sag') return 'voltage_sag';
  return 'online';
}

function mapHostFromDb(row: Record<string, unknown>): SolarHost {
  const connectorTypes = Array.isArray(row.connector_types)
    ? (row.connector_types as string[])
    : [];
  const rawConnector =
    typeof row.connector_type === 'string'
      ? row.connector_type
      : connectorTypes.includes('3pin_15a')
        ? '3pin_15a'
        : connectorTypes[0] ?? '3pin_15a';
  const connector_type: ConnectorType =
    rawConnector === 'type2' ? 'type2' : '3pin_15a';
  const inverter_type: SolarHost['inverter_type'] =
    row.inverter_type === 'grid_tied' ? 'grid_tied' : 'hybrid_storage';

  return {
    id: String(row.id),
    host_name: String(row.host_name ?? ''),
    zone_area: String(row.zone_area ?? ''),
    city: String(row.city ?? 'Multan'),
    lat: Number(row.lat ?? 30.25),
    lng: Number(row.lng ?? 71.5),
    inverter_type,
    connector_type,
    solar_surplus_kw: Number(row.solar_surplus_kw ?? 5),
    battery_backup_kwh:
      typeof row.battery_backup_kwh === 'number'
        ? row.battery_backup_kwh
        : inverter_type === 'hybrid_storage'
          ? 12
          : 0,
    price_per_kwh_pkr: Number(row.price_per_kwh_pkr ?? 25),
    max_safe_amps: Number(row.max_safe_amps ?? 15),
    earthing_verified: Boolean(row.earthing_verified),
    is_available: Boolean(row.is_available),
    feeder_code: String(row.feeder_code ?? 'MEPCO-F14'),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapUrgencyToDb(level: UrgencyLevel): 'critical' | 'standard' | 'scheduled' {
  if (level === 'low') return 'scheduled';
  if (level === 'medium') return 'standard';
  return 'critical';
}

function mapUrgencyFromDb(raw: unknown): UrgencyLevel {
  const val = String(raw ?? 'critical');
  if (val === 'scheduled' || val === 'low') return 'low';
  if (val === 'standard' || val === 'medium') return 'medium';
  return 'critical';
}

function mapRiderRequestFromDb(row: Record<string, unknown>): RiderRequest {
  return {
    id: String(row.id),
    rider_name: String(row.rider_name ?? ''),
    vehicle_model: String(row.vehicle_model ?? 'E-Bike'),
    battery_chemistry: String(row.battery_chemistry ?? 'lithium_ion'),
    detected_soc_pct: Number(row.detected_soc_pct ?? 18),
    urgency_level: mapUrgencyFromDb(row.urgency_level),
    origin_zone: String(row.origin_zone ?? ''),
    destination_zone: String(row.destination_zone ?? ''),
    raw_urdu_transcript: String(row.raw_urdu_transcript ?? ''),
    vision_notes: String(row.vision_notes ?? ''),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapEscrowFromDb(row: Record<string, unknown>): EscrowSession {
  const createdAt = String(row.created_at ?? new Date().toISOString());
  return {
    id: String(row.id),
    request_id: (row.request_id as string | null) ?? null,
    host_id: String(row.host_id),
    unlock_pin: String(row.unlock_pin ?? '0000'),
    allocated_kwh: Number(row.allocated_kwh ?? 0),
    delivered_kwh: Number(row.delivered_kwh ?? 0),
    rate_pkr: Number(row.rate_pkr ?? 0),
    escrow_total_pkr: Number(row.escrow_total_pkr ?? 0),
    platform_fee_pkr: Number(row.platform_fee_pkr ?? 0),
    status: (row.status as EscrowSession['status']) ?? 'reserved',
    reroute_reason: (row.reroute_reason as string | null) ?? null,
    created_at: createdAt,
    updated_at: String(row.updated_at ?? createdAt),
  };
}

function mapLogFromDb(row: Record<string, unknown>): AgentExecutionLog {
  const decisionOutput =
    row.decision_output && typeof row.decision_output === 'object'
      ? (row.decision_output as Record<string, unknown>)
      : {};
  const reasoningSummary =
    typeof row.reasoning_summary === 'string'
      ? row.reasoning_summary
      : typeof decisionOutput.reasoning_summary === 'string'
        ? decisionOutput.reasoning_summary
        : undefined;

  return {
    id: String(row.id),
    session_id: (row.session_id as string | null) ?? null,
    agent_name: row.agent_name as AgentExecutionLog['agent_name'],
    step_order: Number(row.step_order ?? 0),
    tool_called: String(row.tool_called ?? ''),
    input_summary: String(row.input_summary ?? ''),
    reasoning_summary: reasoningSummary,
    decision_output: decisionOutput,
    latency_ms: Number(row.latency_ms ?? 0),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

async function withRetryAndFallback<T>(
  opName: string,
  supaFn: (client: SupabaseClient) => Promise<T>,
  fallbackFn: () => Promise<T> | T,
): Promise<T> {
  const client = getSupabase();
  if (!client) {
    return fallbackFn();
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const result = await supaFn(client);
      lastSupabaseError = null;
      return result;
    } catch (err) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 180));
        continue;
      }
      lastSupabaseError = `${opName} failed: ${err instanceof Error ? err.message : String(err)}`;
      return fallbackFn();
    }
  }
  return fallbackFn();
}

function attachFeeders(
  hosts: SolarHost[],
  feeders: DiscoFeeder[],
): SolarHostWithFeeder[] {
  const map = new Map(feeders.map((f) => [f.feeder_code, f]));
  return hosts.map((h) => ({ ...h, feeder: map.get(h.feeder_code) ?? null }));
}

export async function checkSupabaseHealth(): Promise<SupabaseHealthStatus> {
  const client = getSupabase();
  const mockTables: TableCounts = {
    solar_hosts: mockStore.solar_hosts.length,
    disco_feeders: mockStore.disco_feeders.length,
    rider_requests: mockStore.rider_requests.length,
    escrow_sessions: mockStore.escrow_sessions.length,
    agent_execution_logs: mockStore.agent_execution_logs.length,
  };

  if (!client) {
    return {
      supabase: 'fallback',
      supabase_error:
        'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      tables: mockTables,
    };
  }

  try {
    const [hostsRes, feedersRes, reqsRes, sessRes, logsRes] = await Promise.all([
      client.from('solar_hosts').select('id', { count: 'exact', head: true }),
      client
        .from('disco_feeders')
        .select('feeder_code', { count: 'exact', head: true }),
      client.from('rider_requests').select('id', { count: 'exact', head: true }),
      client.from('escrow_sessions').select('id', { count: 'exact', head: true }),
      client
        .from('agent_execution_logs')
        .select('id', { count: 'exact', head: true }),
    ]);

    const errors = [
      hostsRes.error,
      feedersRes.error,
      reqsRes.error,
      sessRes.error,
      logsRes.error,
    ].filter(Boolean);

    if (errors.length > 0) {
      const msg = errors.map((e) => e!.message).join('; ');
      lastSupabaseError = msg;
      return {
        supabase: 'fallback',
        supabase_error: msg,
        tables: mockTables,
      };
    }

    lastSupabaseError = null;
    return {
      supabase: 'live',
      tables: {
        solar_hosts: hostsRes.count ?? 0,
        disco_feeders: feedersRes.count ?? 0,
        rider_requests: reqsRes.count ?? 0,
        escrow_sessions: sessRes.count ?? 0,
        agent_execution_logs: logsRes.count ?? 0,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supabase health probe failed';
    lastSupabaseError = msg;
    return {
      supabase: 'fallback',
      supabase_error: msg,
      tables: mockTables,
    };
  }
}

export async function resetDemoState(): Promise<{
  storage: 'supabase' | 'fallback';
  mepco_f14_window: { outage_window_start: string; outage_window_end: string };
  feeders_reset: number;
  cleared_sessions: boolean;
  cleared_logs: boolean;
}> {
  const window = computeMepcoF14OutageWindow();
  const now = new Date().toISOString();

  // Always reset local demo store cleanly
  mockStore.disco_feeders = SEED_DISCO_FEEDERS.map((f) =>
    f.feeder_code === 'MEPCO-F14'
      ? {
          ...f,
          current_status: 'online',
          outage_window_start: window.outage_window_start,
          outage_window_end: window.outage_window_end,
          updated_at: now,
        }
      : {
          ...f,
          current_status: 'online',
          updated_at: now,
        },
  );
  mockStore.solar_hosts = SEED_SOLAR_HOSTS.map((h) => ({ ...h }));
  mockStore.escrow_sessions = [];
  mockStore.agent_execution_logs = [];

  const client = getSupabase();
  if (!client) {
    return {
      storage: 'fallback',
      mepco_f14_window: window,
      feeders_reset: mockStore.disco_feeders.length,
      cleared_sessions: true,
      cleared_logs: true,
    };
  }

  try {
    const { data: feederRows, error: listErr } = await client
      .from('disco_feeders')
      .select('feeder_code');
    if (listErr) throw listErr;

    const { error: resetAllErr } = await client
      .from('disco_feeders')
      .update({ current_status: 'online' })
      .neq('feeder_code', '__none__');
    if (resetAllErr) throw resetAllErr;

    const { error: f14Err } = await client
      .from('disco_feeders')
      .update({
        current_status: 'online',
        next_outage_start: window.outage_window_start,
        next_outage_end: window.outage_window_end,
      })
      .eq('feeder_code', 'MEPCO-F14');
    if (f14Err) throw f14Err;

    const { error: delSessErr } = await client
      .from('escrow_sessions')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (delSessErr) throw delSessErr;

    const { error: delLogsErr } = await client
      .from('agent_execution_logs')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (delLogsErr) throw delLogsErr;

    lastSupabaseError = null;
    return {
      storage: 'supabase',
      mepco_f14_window: window,
      feeders_reset: feederRows?.length ?? 0,
      cleared_sessions: true,
      cleared_logs: true,
    };
  } catch (err) {
    lastSupabaseError =
      err instanceof Error ? err.message : 'Demo reset failed on Supabase';
    return {
      storage: 'fallback',
      mepco_f14_window: window,
      feeders_reset: mockStore.disco_feeders.length,
      cleared_sessions: true,
      cleared_logs: true,
    };
  }
}

export function getVoltiRepository(): VoltiRepository {
  const status = getRepositoryStatus();

  return {
    mode: status.mode,

    async listSolarHosts() {
      return withRetryAndFallback(
        'listSolarHosts',
        async (client) => {
          const [{ data: hosts, error: hErr }, { data: feeders, error: fErr }] =
            await Promise.all([
              client.from('solar_hosts').select('*').order('host_name'),
              client.from('disco_feeders').select('*'),
            ]);
          if (hErr) throw hErr;
          if (fErr) throw fErr;
          return attachFeeders(
            (hosts ?? []).map((h) => mapHostFromDb(h as Record<string, unknown>)),
            (feeders ?? []).map((f) =>
              mapFeederFromDb(f as Record<string, unknown>),
            ),
          );
        },
        () =>
          attachFeeders(
            mockStore.solar_hosts.map((h) => ({ ...h, fallback: true })),
            mockStore.disco_feeders.map((f) => ({ ...f, fallback: true })),
          ),
      );
    },

    async updateSolarHost(hostId, patch) {
      return withRetryAndFallback(
        'updateSolarHost',
        async (client) => {
          const { data, error } = await client
            .from('solar_hosts')
            .update(patch)
            .eq('id', hostId)
            .select()
            .single();
          if (error) throw error;
          const feeders = await this.listFeeders();
          return (
            attachFeeders(
              [mapHostFromDb(data as Record<string, unknown>)],
              feeders,
            )[0] ?? null
          );
        },
        () => {
          const idx = mockStore.solar_hosts.findIndex((h) => h.id === hostId);
          if (idx === -1) return null;
          mockStore.solar_hosts[idx] = {
            ...mockStore.solar_hosts[idx],
            ...patch,
            fallback: true,
          };
          return (
            attachFeeders(
              [mockStore.solar_hosts[idx]],
              mockStore.disco_feeders,
            )[0] ?? null
          );
        },
      );
    },

    async listFeeders() {
      return withRetryAndFallback(
        'listFeeders',
        async (client) => {
          const { data, error } = await client
            .from('disco_feeders')
            .select('*')
            .order('feeder_code');
          if (error) throw error;
          return (data ?? []).map((f) =>
            mapFeederFromDb(f as Record<string, unknown>),
          );
        },
        () => mockStore.disco_feeders.map((f) => ({ ...f, fallback: true })),
      );
    },

    async updateFeederStatus(feederCode, current_status) {
      const now = new Date().toISOString();
      return withRetryAndFallback(
        'updateFeederStatus',
        async (client) => {
          const { data, error } = await client
            .from('disco_feeders')
            .update({ current_status: mapFeederStatusToDb(current_status) })
            .eq('feeder_code', feederCode)
            .select()
            .single();
          if (error) throw error;
          return mapFeederFromDb(data as Record<string, unknown>);
        },
        () => {
          const idx = mockStore.disco_feeders.findIndex(
            (f) => f.feeder_code === feederCode,
          );
          if (idx === -1) return null;
          mockStore.disco_feeders[idx] = {
            ...mockStore.disco_feeders[idx],
            current_status,
            updated_at: now,
            fallback: true,
          };
          return { ...mockStore.disco_feeders[idx] };
        },
      );
    },

    async listRiderRequests() {
      return withRetryAndFallback(
        'listRiderRequests',
        async (client) => {
          const { data, error } = await client
            .from('rider_requests')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(50);
          if (error) throw error;
          return (data ?? []).map((r) =>
            mapRiderRequestFromDb(r as Record<string, unknown>),
          );
        },
        () => mockStore.rider_requests.map((r) => ({ ...r, fallback: true })),
      );
    },

    async insertRiderRequest(req) {
      const record: RiderRequest = {
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        ...req,
      };
      return withRetryAndFallback(
        'insertRiderRequest',
        async (client) => {
          const dbPayload = {
            id: record.id,
            rider_name: record.rider_name,
            vehicle_model: record.vehicle_model,
            battery_chemistry: record.battery_chemistry,
            detected_soc_pct: record.detected_soc_pct,
            urgency_level: mapUrgencyToDb(record.urgency_level),
            origin_zone: record.origin_zone,
            destination_zone: record.destination_zone,
            raw_urdu_transcript: record.raw_urdu_transcript,
            vision_notes: record.vision_notes,
            created_at: record.created_at,
          };
          const { data, error } = await client
            .from('rider_requests')
            .insert(dbPayload)
            .select()
            .single();
          if (error) throw error;
          return mapRiderRequestFromDb(data as Record<string, unknown>);
        },
        () => {
          const fallbackRecord: RiderRequest = { ...record, fallback: true };
          mockStore.rider_requests.unshift(fallbackRecord);
          return { ...fallbackRecord };
        },
      );
    },

    async listEscrowSessions() {
      return withRetryAndFallback(
        'listEscrowSessions',
        async (client) => {
          const { data, error } = await client
            .from('escrow_sessions')
            .select('*')
            .order('created_at', { ascending: true })
            .limit(100);
          if (error) throw error;
          return (data ?? []).map((s) =>
            mapEscrowFromDb(s as Record<string, unknown>),
          );
        },
        () => mockStore.escrow_sessions.map((s) => ({ ...s, fallback: true })),
      );
    },

    async getEscrowSessionById(id) {
      return withRetryAndFallback(
        'getEscrowSessionById',
        async (client) => {
          const { data, error } = await client
            .from('escrow_sessions')
            .select('*')
            .eq('id', id)
            .maybeSingle();
          if (error) throw error;
          return data
            ? mapEscrowFromDb(data as Record<string, unknown>)
            : null;
        },
        () => {
          const found = mockStore.escrow_sessions.find((s) => s.id === id);
          return found ? { ...found, fallback: found.fallback ?? true } : null;
        },
      );
    },

    async insertEscrowSession(sess) {
      const now = new Date().toISOString();
      const record: EscrowSession = {
        id: crypto.randomUUID(),
        created_at: now,
        updated_at: now,
        ...sess,
      };
      return withRetryAndFallback(
        'insertEscrowSession',
        async (client) => {
          let requestId = record.request_id;
          if (!requestId) {
            const { data: existingReq } = await client
              .from('rider_requests')
              .select('id')
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (existingReq?.id) {
              requestId = String(existingReq.id);
            } else {
              const autoReqId = crypto.randomUUID();
              const { error: reqInsertErr } = await client
                .from('rider_requests')
                .insert({
                  id: autoReqId,
                  rider_name: 'Multan EV Rider',
                  vehicle_model: 'E-Bike',
                  battery_chemistry: 'lithium_ion',
                  detected_soc_pct: 18,
                  urgency_level: 'critical',
                  origin_zone: 'Air University Multan',
                  destination_zone: 'Bosan Road',
                  raw_urdu_transcript: '',
                  vision_notes: 'Auto-created rider request for escrow session',
                  created_at: now,
                });
              if (reqInsertErr) throw reqInsertErr;
              requestId = autoReqId;
            }
          }

          const dbPayload = {
            id: record.id,
            request_id: requestId,
            host_id: record.host_id,
            unlock_pin: record.unlock_pin,
            allocated_kwh: record.allocated_kwh,
            delivered_kwh: record.delivered_kwh,
            rate_pkr: record.rate_pkr,
            escrow_total_pkr: record.escrow_total_pkr,
            platform_fee_pkr: record.platform_fee_pkr,
            status: record.status,
            reroute_reason: record.reroute_reason,
            created_at: record.created_at,
          };

          const { data, error } = await client
            .from('escrow_sessions')
            .insert(dbPayload)
            .select()
            .single();
          if (error) throw error;
          return mapEscrowFromDb(data as Record<string, unknown>);
        },
        () => {
          const fallbackRecord: EscrowSession = { ...record, fallback: true };
          mockStore.escrow_sessions.push(fallbackRecord);
          return { ...fallbackRecord };
        },
      );
    },

    async updateEscrowSession(id, patch) {
      const now = new Date().toISOString();
      return withRetryAndFallback(
        'updateEscrowSession',
        async (client) => {
          const dbPatch: Record<string, unknown> = {};
          if (patch.status !== undefined) dbPatch.status = patch.status;
          if (patch.delivered_kwh !== undefined) {
            dbPatch.delivered_kwh = patch.delivered_kwh;
          }
          if (patch.reroute_reason !== undefined) {
            dbPatch.reroute_reason = patch.reroute_reason;
          }

          const { data, error } = await client
            .from('escrow_sessions')
            .update(dbPatch)
            .eq('id', id)
            .select()
            .single();
          if (error) throw error;
          return mapEscrowFromDb(data as Record<string, unknown>);
        },
        () => {
          const idx = mockStore.escrow_sessions.findIndex((s) => s.id === id);
          if (idx === -1) return null;
          mockStore.escrow_sessions[idx] = {
            ...mockStore.escrow_sessions[idx],
            ...patch,
            updated_at: now,
            fallback: true,
          };
          return { ...mockStore.escrow_sessions[idx] };
        },
      );
    },

    async listAgentLogs(sessionId) {
      return withRetryAndFallback(
        'listAgentLogs',
        async (client) => {
          let q = client
            .from('agent_execution_logs')
            .select('*')
            .order('created_at', { ascending: true })
            .limit(200);
          if (sessionId) {
            q = q.eq('session_id', sessionId);
          }
          const { data, error } = await q;
          if (error) throw error;
          return (data ?? []).map((l) =>
            mapLogFromDb(l as Record<string, unknown>),
          );
        },
        () => {
          const filtered = sessionId
            ? mockStore.agent_execution_logs.filter(
                (l) => l.session_id === sessionId,
              )
            : mockStore.agent_execution_logs;
          return filtered.map((l) => ({ ...l, fallback: l.fallback ?? true }));
        },
      );
    },

    async insertAgentLog(log) {
      const record: AgentExecutionLog = {
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        ...log,
      };
      return withRetryAndFallback(
        'insertAgentLog',
        async (client) => {
          const dbPayload = {
            id: record.id,
            session_id: record.session_id,
            agent_name: record.agent_name,
            step_order: record.step_order,
            tool_called: record.tool_called,
            input_summary: record.input_summary ?? '',
            decision_output: {
              ...(record.decision_output ?? {}),
              ...(record.reasoning_summary
                ? { reasoning_summary: record.reasoning_summary }
                : {}),
            },
            latency_ms: record.latency_ms,
            created_at: record.created_at,
          };

          const { data, error } = await client
            .from('agent_execution_logs')
            .insert(dbPayload)
            .select()
            .single();
          if (error) throw error;
          return mapLogFromDb(data as Record<string, unknown>);
        },
        () => {
          const fallbackRecord: AgentExecutionLog = { ...record, fallback: true };
          mockStore.agent_execution_logs.push(fallbackRecord);
          return { ...fallbackRecord };
        },
      );
    },
  };
}
