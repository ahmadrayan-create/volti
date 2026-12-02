/* eslint-disable no-console */
import { PLATFORM_FEE_RATE } from '../lib/config.js';

const RAW_BASE_URL =
  process.argv[2] || process.env.VOLTI_URL || 'http://localhost:3000';
const BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');
const TARGET_GRID_HOST_ID = '11111111-1111-4111-8111-111111111103';
const TARGET_FEEDER_CODE = 'MEPCO-F14';

interface CheckRecord {
  name: string;
  passed: boolean;
  detail: string;
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
): Promise<{ status: number; data: T }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new Error(
      `Expected JSON from ${path} (HTTP ${res.status}), got: ${text.slice(0, 120)}`,
    );
  }
  return { status: res.status, data };
}

async function main() {
  console.log(`VOLTI Live Verification Suite -> ${BASE_URL}\n`);
  const results: CheckRecord[] = [];
  const record = (name: string, passed: boolean, detail: string) => {
    results.push({ name, passed, detail });
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name} — ${detail}`);
  };

  // 1. Health is live
  try {
    const { status, data } = await fetchJson<{
      supabase?: string;
      gemini?: string;
      supabase_error?: string;
      gemini_error?: string;
      tables?: Record<string, number>;
    }>('/api/health');

    const expectedTables = [
      'solar_hosts',
      'disco_feeders',
      'rider_requests',
      'escrow_sessions',
      'agent_execution_logs',
    ];
    const hasAllTables = expectedTables.every(
      (t) => typeof data.tables?.[t] === 'number',
    );
    const passed =
      status === 200 &&
      data.supabase === 'live' &&
      data.gemini === 'live' &&
      hasAllTables;
    record(
      '1. health is live',
      passed,
      `HTTP ${status}, supabase=${data.supabase ?? 'unknown'}, gemini=${data.gemini ?? 'unknown'}, tables=${hasAllTables ? '5/5' : 'incomplete'}${data.supabase_error ? ` (${data.supabase_error})` : ''}${data.gemini_error ? ` (${data.gemini_error})` : ''}`,
    );
  } catch (err) {
    record(
      '1. health is live',
      false,
      err instanceof Error ? err.message : 'Request failed',
    );
  }

  // Clean slate before lock/reroute tests so repeated runs are deterministic
  await fetchJson('/api/demo-reset', { method: 'POST', body: '{}' });

  let lockedSessionId = '';
  let lockedPin = '';

  // 2. Locking returns a 4-digit PIN
  try {
    const { status, data } = await fetchJson<{
      status?: string;
      error?: string;
      result?: {
        session?: {
          id: string;
          unlock_pin: string;
          escrow_total_pkr: number;
          status: string;
        };
      };
    }>('/api/orchestrator/route', {
      method: 'POST',
      body: JSON.stringify({
        agent_name: 'agent_3_escrow_guardian',
        action: 'lock_escrow',
        payload: {
          host_id: TARGET_GRID_HOST_ID,
          allocated_kwh: 3.6,
          vehicle_model: 'E-Bike',
          battery_chemistry: 'lithium_ion',
          ambient_temp_override: 46,
        },
      }),
    });

    const session = data.result?.session;
    lockedSessionId = session?.id ?? '';
    lockedPin = session?.unlock_pin ?? '';
    const pinValid = /^\d{4}$/.test(lockedPin);
    const passed = status === 200 && Boolean(lockedSessionId) && pinValid;
    record(
      '2. locking returns a 4-digit PIN',
      passed,
      passed
        ? `session=${lockedSessionId.slice(0, 8)}..., pin=${lockedPin}, escrow=Rs ${session?.escrow_total_pkr}`
        : `HTTP ${status}, error=${data.error ?? 'missing 4-digit PIN'}`,
    );
  } catch (err) {
    record(
      '2. locking returns a 4-digit PIN',
      false,
      err instanceof Error ? err.message : 'Lock request failed',
    );
  }

  // 3. Second lock on same host returns 409
  try {
    const { status, data } = await fetchJson<{ status?: string; error?: string }>(
      '/api/orchestrator/route',
      {
        method: 'POST',
        body: JSON.stringify({
          agent_name: 'agent_3_escrow_guardian',
          action: 'lock_escrow',
          payload: {
            host_id: TARGET_GRID_HOST_ID,
            allocated_kwh: 2.0,
            vehicle_model: 'E-Bike',
          },
        }),
      },
    );
    const passed = status === 409;
    record(
      '3. second lock on same host returns 409',
      passed,
      `HTTP ${status}${data.error ? ` (${data.error})` : ''}`,
    );
  } catch (err) {
    record(
      '3. second lock on same host returns 409',
      false,
      err instanceof Error ? err.message : 'Duplicate lock test failed',
    );
  }

  // 4. Feeder change produces reroute without calling reroute directly
  let reroutedOldSession: {
    id: string;
    status: string;
    delivered_kwh: number;
    rate_pkr: number;
    escrow_total_pkr: number;
  } | null = null;

  try {
    if (!lockedSessionId || !lockedPin) {
      throw new Error('Cannot run feeder reroute check without locked session');
    }

    const verifyRes = await fetchJson<{
      result?: { outcome?: string; session?: { status: string } };
      error?: string;
    }>('/api/orchestrator/route', {
      method: 'POST',
      body: JSON.stringify({
        agent_name: 'agent_3_escrow_guardian',
        action: 'verify_pin',
        payload: { session_id: lockedSessionId, pin: lockedPin },
      }),
    });

    if (verifyRes.status !== 200 || verifyRes.data.result?.outcome !== 'activated') {
      throw new Error(
        `PIN verify failed: outcome=${verifyRes.data.result?.outcome ?? verifyRes.data.error}`,
      );
    }

    const tripRes = await fetchJson<{
      ok?: boolean;
      feeder?: { feeder_code: string; current_status: string };
      error?: string;
    }>('/api/chaos-trip', {
      method: 'POST',
      body: JSON.stringify({ feeder_code: TARGET_FEEDER_CODE }),
    });

    if (
      tripRes.status !== 200 ||
      !tripRes.data.ok ||
      tripRes.data.feeder?.current_status !== 'scheduled_outage'
    ) {
      throw new Error(`Chaos trip failed: ${tripRes.data.error ?? tripRes.status}`);
    }

    const watchdogRes = await fetchJson<{
      ok?: boolean;
      rerouted_count?: number;
      outcomes?: Array<{
        outcome: string;
        old_session: {
          id: string;
          status: string;
          delivered_kwh: number;
          rate_pkr: number;
          escrow_total_pkr: number;
        };
        new_session?: { id: string; status: string; unlock_pin: string };
      }>;
      logs?: Array<{ tool_called: string }>;
    }>('/api/watchdog');

    const rerouteOutcome = watchdogRes.data.outcomes?.find(
      (o) =>
        o.old_session?.id === lockedSessionId && o.outcome === 'rerouted',
    );
    reroutedOldSession = rerouteOutcome?.old_session ?? null;

    const hasWatchdogScanLog = Boolean(
      watchdogRes.data.logs?.some((l) => l.tool_called === 'watchdog_scan'),
    );
    const hasRerouteLog = Boolean(
      watchdogRes.data.logs?.some(
        (l) => l.tool_called === 'trigger_autonomous_reroute',
      ),
    );

    const passed =
      watchdogRes.status === 200 &&
      Boolean(rerouteOutcome) &&
      rerouteOutcome?.old_session.status === 'rerouted' &&
      rerouteOutcome?.new_session?.status === 'active' &&
      hasWatchdogScanLog &&
      hasRerouteLog;

    record(
      '4. feeder change produces reroute',
      passed,
      passed
        ? `chaos-trip(${TARGET_FEEDER_CODE}) -> watchdog rerouted=${watchdogRes.data.rerouted_count}, new_session=${rerouteOutcome?.new_session?.id.slice(0, 8)}..., pin=${rerouteOutcome?.new_session?.unlock_pin}`
        : `watchdog HTTP ${watchdogRes.status}, outcomes=${JSON.stringify(watchdogRes.data.outcomes?.map((o) => o.outcome))}`,
    );
  } catch (err) {
    record(
      '4. feeder change produces reroute',
      false,
      err instanceof Error ? err.message : 'Feeder outage check failed',
    );
  }

  // 5. Refund reconciles
  try {
    if (!reroutedOldSession) {
      throw new Error('No rerouted session available to reconcile refund');
    }
    const deliveredTotal = round2(
      reroutedOldSession.delivered_kwh * reroutedOldSession.rate_pkr,
    );
    const fee = round2(deliveredTotal * PLATFORM_FEE_RATE);
    const hostPayout = round2(deliveredTotal - fee);
    const refund = round2(
      Math.max(0, reroutedOldSession.escrow_total_pkr - deliveredTotal),
    );
    const sum = round2(hostPayout + fee + refund);
    const diff = Math.abs(sum - reroutedOldSession.escrow_total_pkr);

    const auditRes = await fetchJson<{
      checks?: {
        escrow_math_reconciles?: {
          summary?: string;
          reconciled_count?: number;
          total_settled_count?: number;
        };
      };
    }>('/api/judge-proof/audit');

    const mathReconciles = diff <= 0.05 && refund > 0;
    const passed =
      mathReconciles &&
      (auditRes.data.checks?.escrow_math_reconciles?.reconciled_count ?? 0) >= 1;

    record(
      '5. refund reconciles',
      passed,
      `host=Rs ${hostPayout.toFixed(2)} + fee=Rs ${fee.toFixed(2)} + refund=Rs ${refund.toFixed(2)} = Rs ${sum.toFixed(2)} vs escrow=Rs ${reroutedOldSession.escrow_total_pkr.toFixed(2)} (diff=${diff.toFixed(2)}, audit="${auditRes.data.checks?.escrow_math_reconciles?.summary ?? 'n/a'}")`,
    );
  } catch (err) {
    record(
      '5. refund reconciles',
      false,
      err instanceof Error ? err.message : 'Refund reconciliation failed',
    );
  }

  // 6. Reset restores a clean state
  try {
    const resetRes = await fetchJson<{ ok?: boolean }>('/api/demo-reset', {
      method: 'POST',
      body: '{}',
    });
    const [feedersRes, sessionsRes, logsRes] = await Promise.all([
      fetchJson<{ feeders?: Array<{ feeder_code: string; current_status: string }> }>(
        '/api/feeders',
      ),
      fetchJson<{ sessions?: unknown[] }>('/api/sessions'),
      fetchJson<{ logs?: unknown[] }>('/api/logs'),
    ]);

    const feeders = feedersRes.data.feeders ?? [];
    const allFeedersOnline =
      feeders.length > 0 &&
      feeders.every((f) => f.current_status === 'online');
    const sessionsCount = sessionsRes.data.sessions?.length ?? -1;
    const logsCount = logsRes.data.logs?.length ?? -1;
    const passed =
      resetRes.status === 200 &&
      Boolean(resetRes.data.ok) &&
      allFeedersOnline &&
      sessionsCount === 0 &&
      logsCount === 0;

    record(
      '6. reset restores a clean state',
      passed,
      `feeders_online=${allFeedersOnline} (${feeders.length}), sessions=${sessionsCount}, logs=${logsCount}`,
    );
  } catch (err) {
    record(
      '6. reset restores a clean state',
      false,
      err instanceof Error ? err.message : 'Reset check failed',
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\nSummary: ${passedCount}/${results.length} checks PASSED`);
  process.exit(passedCount === results.length ? 0 : 1);
}

void main();
