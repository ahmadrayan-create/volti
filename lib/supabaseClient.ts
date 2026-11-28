import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  appendMockAgentLog,
  appendMockEscrowSession,
  appendMockRiderRequest,
  getMockSolarHostsWithFeeders,
  mockStore,
  updateMockEscrowSession,
  updateMockFeederStatus,
  updateMockSolarHost,
} from './mockData';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  FeederStatus,
  RiderRequest,
  SolarHost,
  SolarHostWithFeeder,
  VoltiDatabase,
} from './types';

function readEnv(key: string): string | undefined {
  if (typeof process !== 'undefined' && process.env) {
    return process.env[key];
  }
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return metaEnv?.[key];
}

const supabaseUrl = readEnv('SUPABASE_URL') ?? readEnv('VITE_SUPABASE_URL') ?? '';
const supabaseAnonKey = readEnv('SUPABASE_ANON_KEY') ?? readEnv('VITE_SUPABASE_ANON_KEY') ?? '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('MY_SUPABASE') &&
    !supabaseAnonKey.includes('MY_SUPABASE'),
);

export const supabase: SupabaseClient<VoltiDatabase> | null = isSupabaseConfigured
  ? createClient<VoltiDatabase>(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    })
  : null;

export interface VoltiDataRepository {
  mode: 'supabase' | 'in_memory_fallback';
  listFeeders(): Promise<DiscoFeeder[]>;
  getFeederByCode(feederCode: string): Promise<DiscoFeeder | null>;
  updateFeederStatus(
    feederCode: string,
    status: FeederStatus,
  ): Promise<DiscoFeeder | null>;
  listSolarHosts(): Promise<SolarHostWithFeeder[]>;
  getSolarHostById(hostId: string): Promise<SolarHostWithFeeder | null>;
  updateSolarHost(
    hostId: string,
    patch: Partial<Pick<SolarHost, 'is_available' | 'price_per_kwh_pkr'>>,
  ): Promise<SolarHostWithFeeder | null>;
  listRiderRequests(): Promise<RiderRequest[]>;
  insertRiderRequest(
    req: Omit<RiderRequest, 'id' | 'created_at'>,
  ): Promise<RiderRequest>;
  listEscrowSessions(): Promise<EscrowSession[]>;
  getEscrowSessionById(id: string): Promise<EscrowSession | null>;
  insertEscrowSession(
    session: Omit<EscrowSession, 'id' | 'created_at'>,
  ): Promise<EscrowSession>;
  updateEscrowSession(
    id: string,
    patch: Partial<EscrowSession>,
  ): Promise<EscrowSession | null>;
  listAgentLogs(sessionId?: string): Promise<AgentExecutionLog[]>;
  insertAgentLog(
    log: Omit<AgentExecutionLog, 'id' | 'created_at'>,
  ): Promise<AgentExecutionLog>;
}

export function getVoltiRepository(): VoltiDataRepository {
  if (!supabase) {
    return {
      mode: 'in_memory_fallback',
      async listFeeders() {
        return mockStore.disco_feeders;
      },
      async getFeederByCode(feederCode) {
        return (
          mockStore.disco_feeders.find((f) => f.feeder_code === feederCode) ?? null
        );
      },
      async updateFeederStatus(feederCode, status) {
        return updateMockFeederStatus(feederCode, status);
      },
      async listSolarHosts() {
        return getMockSolarHostsWithFeeders();
      },
      async getSolarHostById(hostId) {
        return (
          getMockSolarHostsWithFeeders().find((h) => h.id === hostId) ?? null
        );
      },
      async updateSolarHost(hostId, patch) {
        return updateMockSolarHost(hostId, patch);
      },
      async listRiderRequests() {
        return [...mockStore.rider_requests];
      },
      async insertRiderRequest(req) {
        return appendMockRiderRequest(req);
      },
      async listEscrowSessions() {
        return [...mockStore.escrow_sessions];
      },
      async getEscrowSessionById(id) {
        return mockStore.escrow_sessions.find((s) => s.id === id) ?? null;
      },
      async insertEscrowSession(session) {
        return appendMockEscrowSession(session);
      },
      async updateEscrowSession(id, patch) {
        return updateMockEscrowSession(id, patch);
      },
      async listAgentLogs(sessionId?: string) {
        if (!sessionId) return [...mockStore.agent_execution_logs];
        return mockStore.agent_execution_logs.filter((l) => l.session_id === sessionId);
      },
      async insertAgentLog(log) {
        return appendMockAgentLog(log);
      },
    };
  }

  return {
    mode: 'supabase',
    async listFeeders() {
      const { data, error } = await supabase
        .from('disco_feeders')
        .select('*')
        .order('feeder_code', { ascending: true });
      if (error) throw error;
      return (data ?? []) as DiscoFeeder[];
    },
    async getFeederByCode(feederCode) {
      const { data, error } = await supabase
        .from('disco_feeders')
        .select('*')
        .eq('feeder_code', feederCode)
        .maybeSingle();
      if (error) throw error;
      return (data as DiscoFeeder | null) ?? null;
    },
    async updateFeederStatus(feederCode, status) {
      const { data, error } = await supabase
        .from('disco_feeders')
        .update({ current_status: status })
        .eq('feeder_code', feederCode)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return (data as DiscoFeeder | null) ?? null;
    },
    async listSolarHosts() {
      const [{ data: hosts, error: hostsErr }, { data: feeders, error: feedersErr }] =
        await Promise.all([
          supabase.from('solar_hosts').select('*').order('city', { ascending: true }),
          supabase.from('disco_feeders').select('*'),
        ]);
      if (hostsErr) throw hostsErr;
      if (feedersErr) throw feedersErr;

      const feederMap = new Map(
        ((feeders ?? []) as DiscoFeeder[]).map((f) => [f.feeder_code, f]),
      );
      return ((hosts ?? []) as SolarHost[]).map((host) => ({
        ...host,
        feeder: feederMap.get(host.feeder_code),
      }));
    },
    async getSolarHostById(hostId) {
      const { data: host, error } = await supabase
        .from('solar_hosts')
        .select('*')
        .eq('id', hostId)
        .maybeSingle();
      if (error) throw error;
      if (!host) return null;
      const typedHost = host as SolarHost;
      const feeder = await this.getFeederByCode(typedHost.feeder_code);
      return { ...typedHost, feeder: feeder ?? undefined };
    },
    async updateSolarHost(hostId, patch) {
      const { data: host, error } = await supabase
        .from('solar_hosts')
        .update(patch)
        .eq('id', hostId)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!host) return null;
      const typedHost = host as SolarHost;
      const feeder = await this.getFeederByCode(typedHost.feeder_code);
      return { ...typedHost, feeder: feeder ?? undefined };
    },
    async listRiderRequests() {
      const { data, error } = await supabase
        .from('rider_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as RiderRequest[];
    },
    async insertRiderRequest(req) {
      const { data, error } = await supabase
        .from('rider_requests')
        .insert(req)
        .select('*')
        .single();
      if (error) throw error;
      return data as RiderRequest;
    },
    async listEscrowSessions() {
      const { data, error } = await supabase
        .from('escrow_sessions')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as EscrowSession[];
    },
    async getEscrowSessionById(id) {
      const { data, error } = await supabase
        .from('escrow_sessions')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return (data as EscrowSession | null) ?? null;
    },
    async insertEscrowSession(session) {
      const { data, error } = await supabase
        .from('escrow_sessions')
        .insert(session)
        .select('*')
        .single();
      if (error) throw error;
      return data as EscrowSession;
    },
    async updateEscrowSession(id, patch) {
      const { data, error } = await supabase
        .from('escrow_sessions')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return (data as EscrowSession | null) ?? null;
    },
    async listAgentLogs(sessionId?: string) {
      let query = supabase
        .from('agent_execution_logs')
        .select('*')
        .order('step_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (sessionId) {
        query = query.eq('session_id', sessionId);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as AgentExecutionLog[];
    },
    async insertAgentLog(log) {
      const { data, error } = await supabase
        .from('agent_execution_logs')
        .insert(log)
        .select('*')
        .single();
      if (error) throw error;
      return data as AgentExecutionLog;
    },
  };
}
