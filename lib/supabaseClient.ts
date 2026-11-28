import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  appendMockAgentLog,
  getMockSolarHostsWithFeeders,
  mockStore,
} from './mockData';
import type {
  AgentExecutionLog,
  DiscoFeeder,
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
  listSolarHosts(): Promise<SolarHostWithFeeder[]>;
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
      async listSolarHosts() {
        return getMockSolarHostsWithFeeders();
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
