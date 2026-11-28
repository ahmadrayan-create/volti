import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  SEED_AGENT_LOGS,
  SEED_DISCO_FEEDERS,
  SEED_ESCROW_SESSIONS,
  SEED_RIDER_REQUESTS,
  SEED_SOLAR_HOSTS,
} from './mockData';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  FeederStatus,
  RiderRequest,
  SolarHost,
  SolarHostWithFeeder,
} from './types';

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

let runtimeFallbackActive = false;
let fallbackReason: string | null = null;
let cachedSupabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  if (!cachedSupabase) {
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
  const hasSupa = Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_ANON_KEY?.trim(),
  );
  if (!hasSupa) {
    return {
      mode: 'in_memory_fallback',
      fallback_active: true,
      fallback_reason: 'SUPABASE_URL / SUPABASE_ANON_KEY not set — using local store.',
    };
  }
  return {
    mode: runtimeFallbackActive ? 'in_memory_fallback' : 'supabase',
    fallback_active: runtimeFallbackActive,
    fallback_reason: fallbackReason,
  };
}

async function withRetryAndFallback<T>(
  opName: string,
  supaFn: () => Promise<T>,
  fallbackFn: () => Promise<T> | T,
): Promise<T> {
  const client = getSupabase();
  if (!client || runtimeFallbackActive) {
    return fallbackFn();
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await supaFn();
    } catch (err) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 180));
        continue;
      }
      runtimeFallbackActive = true;
      fallbackReason = `${opName} failed (${err instanceof Error ? err.message : 'network error'}); switched to local fallback.`;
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

export function getVoltiRepository(): VoltiRepository {
  const status = getRepositoryStatus();

  return {
    mode: status.mode,

    async listSolarHosts() {
      return withRetryAndFallback(
        'listSolarHosts',
        async () => {
          const client = getSupabase()!;
          const [{ data: hosts, error: hErr }, { data: feeders, error: fErr }] =
            await Promise.all([
              client.from('solar_hosts').select('*').order('host_name'),
              client.from('disco_feeders').select('*'),
            ]);
          if (hErr) throw hErr;
          if (fErr) throw fErr;
          return attachFeeders(
            (hosts ?? []) as SolarHost[],
            (feeders ?? []) as DiscoFeeder[],
          );
        },
        () => attachFeeders(mockStore.solar_hosts, mockStore.disco_feeders),
      );
    },

    async updateSolarHost(hostId, patch) {
      return withRetryAndFallback(
        'updateSolarHost',
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('solar_hosts')
            .update(patch)
            .eq('id', hostId)
            .select()
            .single();
          if (error) throw error;
          const feeders = await this.listFeeders();
          return attachFeeders([data as SolarHost], feeders)[0] ?? null;
        },
        () => {
          const idx = mockStore.solar_hosts.findIndex((h) => h.id === hostId);
          if (idx === -1) return null;
          mockStore.solar_hosts[idx] = { ...mockStore.solar_hosts[idx], ...patch };
          return (
            attachFeeders([mockStore.solar_hosts[idx]], mockStore.disco_feeders)[0] ??
            null
          );
        },
      );
    },

    async listFeeders() {
      return withRetryAndFallback(
        'listFeeders',
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('disco_feeders')
            .select('*')
            .order('feeder_code');
          if (error) throw error;
          return (data ?? []) as DiscoFeeder[];
        },
        () => mockStore.disco_feeders.map((f) => ({ ...f })),
      );
    },

    async updateFeederStatus(feederCode, current_status) {
      const now = new Date().toISOString();
      return withRetryAndFallback(
        'updateFeederStatus',
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('disco_feeders')
            .update({ current_status, updated_at: now })
            .eq('feeder_code', feederCode)
            .select()
            .single();
          if (error) throw error;
          return data as DiscoFeeder;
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
          };
          return { ...mockStore.disco_feeders[idx] };
        },
      );
    },

    async listRiderRequests() {
      return withRetryAndFallback(
        'listRiderRequests',
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('rider_requests')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(50);
          if (error) throw error;
          return (data ?? []) as RiderRequest[];
        },
        () => [...mockStore.rider_requests],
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
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('rider_requests')
            .insert(record)
            .select()
            .single();
          if (error) throw error;
          return data as RiderRequest;
        },
        () => {
          mockStore.rider_requests.unshift(record);
          return { ...record };
        },
      );
    },

    async listEscrowSessions() {
      return withRetryAndFallback(
        'listEscrowSessions',
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('escrow_sessions')
            .select('*')
            .order('created_at', { ascending: true })
            .limit(100);
          if (error) throw error;
          return (data ?? []) as EscrowSession[];
        },
        () => [...mockStore.escrow_sessions],
      );
    },

    async getEscrowSessionById(id) {
      return withRetryAndFallback(
        'getEscrowSessionById',
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('escrow_sessions')
            .select('*')
            .eq('id', id)
            .maybeSingle();
          if (error) throw error;
          return (data as EscrowSession | null) ?? null;
        },
        () => mockStore.escrow_sessions.find((s) => s.id === id) ?? null,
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
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('escrow_sessions')
            .insert(record)
            .select()
            .single();
          if (error) throw error;
          return data as EscrowSession;
        },
        () => {
          mockStore.escrow_sessions.push(record);
          return { ...record };
        },
      );
    },

    async updateEscrowSession(id, patch) {
      const now = new Date().toISOString();
      return withRetryAndFallback(
        'updateEscrowSession',
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('escrow_sessions')
            .update({ ...patch, updated_at: now })
            .eq('id', id)
            .select()
            .single();
          if (error) throw error;
          return data as EscrowSession;
        },
        () => {
          const idx = mockStore.escrow_sessions.findIndex((s) => s.id === id);
          if (idx === -1) return null;
          mockStore.escrow_sessions[idx] = {
            ...mockStore.escrow_sessions[idx],
            ...patch,
            updated_at: now,
          };
          return { ...mockStore.escrow_sessions[idx] };
        },
      );
    },

    async listAgentLogs(sessionId) {
      return withRetryAndFallback(
        'listAgentLogs',
        async () => {
          const client = getSupabase()!;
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
          return (data ?? []) as AgentExecutionLog[];
        },
        () =>
          sessionId
            ? mockStore.agent_execution_logs.filter(
                (l) => l.session_id === sessionId,
              )
            : [...mockStore.agent_execution_logs],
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
        async () => {
          const client = getSupabase()!;
          const { data, error } = await client
            .from('agent_execution_logs')
            .insert(record)
            .select()
            .single();
          if (error) throw error;
          return data as AgentExecutionLog;
        },
        () => {
          mockStore.agent_execution_logs.push(record);
          return { ...record };
        },
      );
    },
  };
}
