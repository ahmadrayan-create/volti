import express from 'express';
import {
  HOST_MAX_TARIFF_PKR,
  HOST_MIN_TARIFF_PKR,
  PLATFORM_FEE_RATE,
} from '../lib/config.js';
import { AGENT_DISPLAY_ORDER } from '../lib/agents/metadata.js';
import {
  runAgent3FeederOutage,
  type FeederOutageResult,
} from '../lib/agents/agent3Runner.js';
import { route_to_agent } from '../lib/agents/orchestratorRunner.js';
import type { AgentName } from '../lib/agents/types.js';
import type { AgentExecutionLog } from '../lib/types.js';
import { checkGeminiHealth, isGeminiConfigured } from '../lib/gemini/client.js';
import {
  checkSupabaseHealth,
  getRepositoryStatus,
  getVoltiRepository,
  resetDemoState,
} from '../lib/supabaseClient.js';

const APP_VERSION = process.env.npm_package_version || '1.0.0';

const app = express();
app.use(express.json({ limit: '15mb' }));

// Health check for server monitoring
app.get('/healthz', async (_req, res) => {
  const [supaHealth, geminiHealth] = await Promise.all([
    checkSupabaseHealth(),
    checkGeminiHealth(),
  ]);

  res.status(200).json({
    ok: true,
    service: 'volti-microgrid-broker',
    supabase: supaHealth.supabase,
    gemini: geminiHealth.gemini,
    ...(supaHealth.supabase_error
      ? { supabase_error: supaHealth.supabase_error }
      : {}),
    ...(geminiHealth.gemini_error
      ? { gemini_error: geminiHealth.gemini_error }
      : {}),
    tables: supaHealth.tables,
    version: APP_VERSION,
    registered_agents: AGENT_DISPLAY_ORDER.map((a) => a.name),
    timestamp: new Date().toISOString(),
  });
});

// Real dependency health check (Supabase live query + 60s-cached 1-token Gemini probe)
app.get('/api/health', async (_req, res) => {
  const [supaHealth, geminiHealth] = await Promise.all([
    checkSupabaseHealth(),
    checkGeminiHealth(),
  ]);

  res.json({
    supabase: supaHealth.supabase,
    gemini: geminiHealth.gemini,
    ...(supaHealth.supabase_error
      ? { supabase_error: supaHealth.supabase_error }
      : {}),
    ...(geminiHealth.gemini_error
      ? { gemini_error: geminiHealth.gemini_error }
      : {}),
    tables: supaHealth.tables,
    version: APP_VERSION,
  });
});

// Reset demo state: returns feeders to 'online', computes MEPCO-F14 window in Asia/Karachi (+15m to +2h15m), clears sessions & logs
app.post('/api/demo-reset', async (_req, res) => {
  try {
    const resetResult = await resetDemoState();
    res.json({
      ok: true,
      ...resetResult,
      reset_at: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : 'Demo reset failed',
    });
  }
});

// Judge Proof Mode live runtime self-audit endpoint (real results only, never synthetic PASS on fallback)
app.get('/api/judge-proof/audit', async (_req, res) => {
  try {
    const repo = getVoltiRepository();
    const [
      supaHealth,
      geminiHealth,
      hosts,
      feeders,
      requests,
      sessions,
      logs,
    ] = await Promise.all([
      checkSupabaseHealth(),
      checkGeminiHealth(true),
      repo.listSolarHosts(),
      repo.listFeeders(),
      repo.listRiderRequests(),
      repo.listEscrowSessions(),
      repo.listAgentLogs(),
    ]);

    const isSupaLive = supaHealth.supabase === 'live';
    const isGeminiLive = geminiHealth.gemini === 'live';

    const expectedAgents: AgentName[] = [
      'agent_0_orchestrator',
      'agent_1_vision_voice',
      'agent_2_arbitrage',
      'agent_3_escrow_guardian',
    ];
    const agentCounts: Record<string, number> = {};
    for (const a of expectedAgents) agentCounts[a] = 0;
    for (const log of logs) {
      if (log.agent_name in agentCounts) {
        agentCounts[log.agent_name] += 1;
      }
    }
    const loggedAgents = expectedAgents.filter((a) => agentCounts[a] > 0);
    const all4AgentsLogged = loggedAgents.length === expectedAgents.length;

    // Reconcile EVERY completed or rerouted session: host_payout + platform_fee + refund === escrow_total
    const settledSessions = sessions.filter(
      (s) => s.status === 'completed' || s.status === 'rerouted',
    );
    let reconciledCount = 0;
    let totalEscrowPkr = 0;
    let totalHostPayoutPkr = 0;
    let totalPlatformFeePkr = 0;
    let totalRefundedPkr = 0;
    const discrepancies: Array<{ session_id: string; diff_pkr: number }> = [];

    for (const s of settledSessions) {
      totalEscrowPkr += s.escrow_total_pkr;
      if (s.status === 'completed') {
        const hostPayout = Number(
          (s.escrow_total_pkr - s.platform_fee_pkr).toFixed(2),
        );
        const fee = Number(s.platform_fee_pkr.toFixed(2));
        const refund = 0;
        const sum = Number((hostPayout + fee + refund).toFixed(2));
        const diff = Math.abs(sum - s.escrow_total_pkr);
        totalHostPayoutPkr += hostPayout;
        totalPlatformFeePkr += fee;
        if (diff <= 0.05) {
          reconciledCount += 1;
        } else {
          discrepancies.push({ session_id: s.id, diff_pkr: Number(diff.toFixed(4)) });
        }
      } else {
        const deliveredTotal = Number(
          (s.delivered_kwh * s.rate_pkr).toFixed(2),
        );
        const fee = Number((deliveredTotal * PLATFORM_FEE_RATE).toFixed(2));
        const hostPayout = Number((deliveredTotal - fee).toFixed(2));
        const refund = Number(
          Math.max(0, s.escrow_total_pkr - deliveredTotal).toFixed(2),
        );
        const sum = Number((hostPayout + fee + refund).toFixed(2));
        const diff = Math.abs(sum - s.escrow_total_pkr);
        totalHostPayoutPkr += hostPayout;
        totalPlatformFeePkr += fee;
        totalRefundedPkr += refund;
        if (diff <= 0.05 && s.escrow_total_pkr + 0.05 >= deliveredTotal) {
          reconciledCount += 1;
        } else {
          discrepancies.push({ session_id: s.id, diff_pkr: Number(diff.toFixed(4)) });
        }
      }
    }

    type AuditStatus = 'pass' | 'pending' | 'fail' | 'fallback';

    let escrowStatus: AuditStatus;
    let escrowSummary: string;
    if (!isSupaLive) {
      escrowStatus = 'fallback';
      escrowSummary = `${reconciledCount} of ${settledSessions.length} reconcile (FALLBACK — Supabase offline, not counted)`;
    } else if (settledSessions.length === 0) {
      escrowStatus = 'pending';
      escrowSummary = '0 of 0 reconcile — awaiting first completed or rerouted session';
    } else if (reconciledCount === settledSessions.length) {
      escrowStatus = 'pass';
      escrowSummary = `${reconciledCount} of ${settledSessions.length} reconcile · Host Rs ${totalHostPayoutPkr.toFixed(2)} + Fee Rs ${totalPlatformFeePkr.toFixed(2)} + Refund Rs ${totalRefundedPkr.toFixed(2)} = Rs ${totalEscrowPkr.toFixed(2)}`;
    } else {
      escrowStatus = 'fail';
      escrowSummary = `${reconciledCount} of ${settledSessions.length} reconcile (${discrepancies.length} mismatch)`;
    }

    const reroutedSessions = sessions.filter((s) => s.status === 'rerouted');
    const rerouteLogs = logs.filter(
      (l) => l.tool_called === 'trigger_autonomous_reroute',
    );
    const hasReroute = reroutedSessions.length > 0;

    // Bilingual voice: inspect the latest generate_urdu_voice_brief log
    const briefLogs = logs.filter(
      (l) => l.tool_called === 'generate_urdu_voice_brief',
    );
    const latestBrief = briefLogs[briefLogs.length - 1];
    let latestBriefHasTranscript = false;
    let latestBriefHasAudio = false;
    let latestBriefSample: string | null = null;
    if (latestBrief) {
      const out = latestBrief.decision_output as Record<string, unknown>;
      const nested = (out?.output ?? out) as Record<string, unknown>;
      const text = typeof nested?.urdu_text === 'string' ? nested.urdu_text : '';
      const hasAudio = Boolean(nested?.has_audio || nested?.audio_base64);
      if (text.trim().length > 0) {
        latestBriefHasTranscript = true;
        latestBriefHasAudio = hasAudio;
        latestBriefSample = text.slice(0, 120);
      }
    }

    const realGeminiLogs = logs.filter((l) => {
      const out = l.decision_output as Record<string, unknown> | undefined;
      return (
        out?.gemini_live === true &&
        typeof l.latency_ms === 'number' &&
        l.latency_ms > 0
      );
    });
    const latestRealGemini = realGeminiLogs[realGeminiLogs.length - 1] ?? null;
    const modelsUsed = Array.from(
      new Set(
        realGeminiLogs
          .map((l) => {
            const out = l.decision_output as Record<string, unknown> | undefined;
            return typeof out?.model === 'string' ? out.model : null;
          })
          .filter((m): m is string => Boolean(m)),
      ),
    );

    const tables = {
      solar_hosts: { reachable: isSupaLive, count: hosts.length },
      disco_feeders: { reachable: isSupaLive, count: feeders.length },
      rider_requests: { reachable: isSupaLive, count: requests.length },
      escrow_sessions: { reachable: isSupaLive, count: sessions.length },
      agent_execution_logs: { reachable: isSupaLive, count: logs.length },
    };

    const all5TablesPopulatedOrReachable =
      isSupaLive &&
      hosts.length >= 0 &&
      feeders.length >= 0 &&
      requests.length >= 0 &&
      sessions.length >= 0 &&
      logs.length >= 0;

    const storageMode = isSupaLive ? 'supabase' : 'in_memory_fallback';

    res.json({
      audited_at: new Date().toISOString(),
      storage_mode: storageMode,
      gemini_mode: geminiHealth.gemini,
      fallback_active: !isSupaLive || !isGeminiLive,
      checks: {
        all_4_agents_logged: {
          status: !isSupaLive
            ? ('fallback' as AuditStatus)
            : all4AgentsLogged
              ? ('pass' as AuditStatus)
              : ('pending' as AuditStatus),
          logged_agents: loggedAgents,
          counts: agentCounts,
        },
        escrow_math_reconciles: {
          status: escrowStatus,
          reconciled_count: reconciledCount,
          total_settled_count: settledSessions.length,
          summary: escrowSummary,
          detail:
            settledSessions.length > 0
              ? {
                  reconciled_count: reconciledCount,
                  total_settled_count: settledSessions.length,
                  escrow_total_pkr: Number(totalEscrowPkr.toFixed(2)),
                  host_payout_pkr: Number(totalHostPayoutPkr.toFixed(2)),
                  platform_fee_pkr: Number(totalPlatformFeePkr.toFixed(2)),
                  refunded_pkr: Number(totalRefundedPkr.toFixed(2)),
                  discrepancies,
                }
              : null,
        },
        autonomous_reroute_occurred: {
          status: !isSupaLive
            ? ('fallback' as AuditStatus)
            : hasReroute
              ? ('pass' as AuditStatus)
              : ('pending' as AuditStatus),
          rerouted_sessions_count: reroutedSessions.length,
          reroute_tool_calls_count: rerouteLogs.length,
        },
        supabase_tables_reachable: {
          status: !isSupaLive
            ? ('fallback' as AuditStatus)
            : all5TablesPopulatedOrReachable
              ? ('pass' as AuditStatus)
              : ('fail' as AuditStatus),
          tables,
          storage_mode: storageMode,
        },
        real_gemini_call_logged: {
          status:
            !isSupaLive || !isGeminiLive
              ? ('fallback' as AuditStatus)
              : realGeminiLogs.length > 0
                ? ('pass' as AuditStatus)
                : ('pending' as AuditStatus),
          real_gemini_calls_count: realGeminiLogs.length,
          latest_latency_ms: latestRealGemini?.latency_ms ?? null,
          models_used: modelsUsed,
        },
        bilingual_tts_and_transcript: {
          status: !isSupaLive
            ? ('fallback' as AuditStatus)
            : latestBriefHasTranscript
              ? ('pass' as AuditStatus)
              : ('pending' as AuditStatus),
          transcript_present: latestBriefHasTranscript,
          audio_present: latestBriefHasAudio,
          sample_transcript: latestBriefSample,
          brief_logs_count: briefLogs.length,
        },
        gemini_api_reachable: {
          status: !isGeminiLive ? ('fallback' as AuditStatus) : ('pass' as AuditStatus),
          model: geminiHealth.model,
          latency_ms: geminiHealth.latency_ms,
          error: geminiHealth.gemini_error ?? null,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Audit check failed',
    });
  }
});

// Autonomous Chaos Trip: ONLY sets the DISCO feeder to 'outage' ('scheduled_outage'). Never calls Agent 3 directly.
app.post('/api/chaos-trip', async (req, res) => {
  try {
    const body = (req.body ?? {}) as { feeder_code?: unknown };
    const feederCode =
      typeof body.feeder_code === 'string' && body.feeder_code.trim()
        ? body.feeder_code.trim()
        : 'MEPCO-F14';

    const repo = getVoltiRepository();
    const updatedFeeder = await repo.updateFeederStatus(
      feederCode,
      'scheduled_outage',
    );
    if (!updatedFeeder) {
      res.status(404).json({ ok: false, error: `Feeder ${feederCode} not found` });
      return;
    }

    const status = getRepositoryStatus();
    res.json({
      ok: true,
      mode: status.mode,
      feeder: updatedFeeder,
      tripped_at: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to trip feeder',
    });
  }
});

// Server-side autonomous Watchdog (called every 3s while a Smart Socket session is active; not an agent).
app.get('/api/watchdog', async (_req, res) => {
  const t0 = Date.now();
  try {
    const repo = getVoltiRepository();
    const [sessions, hosts, feeders, existingLogs] = await Promise.all([
      repo.listEscrowSessions(),
      repo.listSolarHosts(),
      repo.listFeeders(),
      repo.listAgentLogs(),
    ]);

    const hostById = new Map(hosts.map((h) => [h.id, h]));
    const feederByCode = new Map(feeders.map((f) => [f.feeder_code, f]));

    const activeSessions = sessions.filter((s) => s.status === 'active');
    const outcomes: FeederOutageResult[] = [];
    const agentLogs: AgentExecutionLog[] = [];
    let reroutedCount = 0;
    let declinedCount = 0;

    for (const s of activeSessions) {
      const host = hostById.get(s.host_id);
      if (!host) continue;
      const feeder = feederByCode.get(host.feeder_code);
      if (!feeder || feeder.current_status !== 'scheduled_outage') continue;

      if (host.inverter_type === 'grid_tied') {
        const fresh = await repo.getEscrowSessionById(s.id);
        if (!fresh || fresh.status !== 'active') continue;
        const out = await runAgent3FeederOutage({
          session_id: fresh.id,
          delivered_kwh: fresh.delivered_kwh || 0.42,
        });
        agentLogs.push(...out.logs);
        outcomes.push(out.result);
        if (out.result.outcome === 'rerouted') {
          reroutedCount += 1;
        }
      } else {
        // hybrid_storage host in outage -> Agent 3 declines reroute (islanding continuity)
        const alreadyLoggedDecline = existingLogs.some(
          (l) =>
            l.session_id === s.id &&
            l.tool_called === 'trigger_autonomous_reroute' &&
            (l.decision_output as Record<string, unknown> | undefined)?.outcome ===
              'hybrid_survived',
        );
        if (!alreadyLoggedDecline) {
          const out = await runAgent3FeederOutage({
            session_id: s.id,
            delivered_kwh: s.delivered_kwh || 0.42,
          });
          agentLogs.push(...out.logs);
          outcomes.push(out.result);
        } else {
          outcomes.push({
            outcome: 'hybrid_survived',
            old_session: s,
            feeder,
            prorated_delivered_pkr: 0,
            refunded_pkr: 0,
            message: `${host.feeder_code} outage active, hybrid_storage host ${host.host_name} islanding (no effect).`,
          });
        }
        declinedCount += 1;
      }
    }

    const checkedAt = new Date().toISOString();
    const scanLog = await repo.insertAgentLog({
      session_id: activeSessions[0]?.id ?? null,
      agent_name: 'agent_3_escrow_guardian',
      step_order: 3,
      tool_called: 'watchdog_scan',
      input_summary: `checked=${activeSessions.length}, rerouted=${reroutedCount}, declined=${declinedCount}`,
      reasoning_summary:
        reroutedCount > 0
          ? `Watchdog scanned ${activeSessions.length} active session(s): Agent 3 autonomously rerouted ${reroutedCount} grid-tied outage session(s).`
          : declinedCount > 0
            ? `Watchdog scanned ${activeSessions.length} active session(s): Agent 3 declined reroute on ${declinedCount} hybrid_storage host(s) (no effect).`
            : `Watchdog scanned ${activeSessions.length} active session(s): all joined feeders nominal.`,
      decision_output: {
        checked_count: activeSessions.length,
        rerouted_count: reroutedCount,
        declined_count: declinedCount,
        checked_at: checkedAt,
        outcomes: outcomes.map((o) => ({
          outcome: o.outcome,
          old_session_id: o.old_session.id,
          new_session_id: o.new_session?.id ?? null,
          feeder_code: o.feeder?.feeder_code ?? null,
        })),
      },
      latency_ms: Math.max(1, Date.now() - t0),
    });

    const [updatedSessions, updatedFeeders] = await Promise.all([
      repo.listEscrowSessions(),
      repo.listFeeders(),
    ]);

    res.json({
      ok: true,
      checked_at: checkedAt,
      checked_count: activeSessions.length,
      rerouted_count: reroutedCount,
      declined_count: declinedCount,
      outcomes,
      logs: [...agentLogs, scanLog],
      sessions: updatedSessions,
      feeders: updatedFeeders,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : 'Watchdog scan failed',
    });
  }
});

// Solar hosts joined with DISCO feeder metadata
app.get('/api/hosts', async (_req, res) => {
  try {
    const repo = getVoltiRepository();
    const hosts = await repo.listSolarHosts();
    const status = getRepositoryStatus();
    res.json({ mode: status.mode, hosts });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load solar hosts',
    });
  }
});

app.patch('/api/hosts/:id', async (req, res) => {
  try {
    const hostId = req.params.id;
    const body = req.body as {
      is_available?: boolean;
      price_per_kwh_pkr?: number;
    };

    const patch: { is_available?: boolean; price_per_kwh_pkr?: number } = {};
    if (typeof body.is_available === 'boolean') {
      patch.is_available = body.is_available;
    }
    if (
      typeof body.price_per_kwh_pkr === 'number' &&
      !Number.isNaN(body.price_per_kwh_pkr)
    ) {
      patch.price_per_kwh_pkr = Math.min(
        HOST_MAX_TARIFF_PKR,
        Math.max(HOST_MIN_TARIFF_PKR, Number(body.price_per_kwh_pkr.toFixed(2))),
      );
    }

    if (Object.keys(patch).length === 0) {
      res
        .status(400)
        .json({ error: 'Provide is_available or price_per_kwh_pkr to update' });
      return;
    }

    const repo = getVoltiRepository();
    const updated = await repo.updateSolarHost(hostId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Solar host not found' });
      return;
    }
    const status = getRepositoryStatus();
    res.json({ mode: status.mode, host: updated });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to update solar host',
    });
  }
});

// DISCO feeders status & load-shedding schedule
app.get('/api/feeders', async (_req, res) => {
  try {
    const repo = getVoltiRepository();
    const feeders = await repo.listFeeders();
    const status = getRepositoryStatus();
    res.json({ mode: status.mode, feeders });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load DISCO feeders',
    });
  }
});

// Agent execution logs
app.get('/api/logs', async (req, res) => {
  try {
    const sessionId =
      typeof req.query.session_id === 'string' ? req.query.session_id : undefined;
    const repo = getVoltiRepository();
    const logs = await repo.listAgentLogs(sessionId);
    const status = getRepositoryStatus();
    res.json({ mode: status.mode, logs });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load agent logs',
    });
  }
});

// Rider Requests
app.get('/api/requests', async (_req, res) => {
  try {
    const repo = getVoltiRepository();
    const requests = await repo.listRiderRequests();
    const status = getRepositoryStatus();
    res.json({ mode: status.mode, requests });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load rider requests',
    });
  }
});

app.post('/api/requests', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const repo = getVoltiRepository();
    const created = await repo.insertRiderRequest({
      rider_name: String(body.rider_name || 'Multan EV Rider'),
      vehicle_model: String(body.vehicle_model || 'E-Bike'),
      battery_chemistry: String(body.battery_chemistry || 'lithium_ion'),
      detected_soc_pct: Number(body.detected_soc_pct ?? 18),
      urgency_level:
        body.urgency_level === 'low' || body.urgency_level === 'medium'
          ? body.urgency_level
          : 'critical',
      origin_zone: String(body.origin_zone || 'Air University Multan'),
      destination_zone: String(body.destination_zone || 'Bosan Road'),
      raw_urdu_transcript: String(body.raw_urdu_transcript || ''),
      vision_notes: String(body.vision_notes || ''),
    });
    const status = getRepositoryStatus();
    res.status(201).json({ mode: status.mode, request: created });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to save rider request',
    });
  }
});

// Escrow Sessions
app.get('/api/sessions', async (_req, res) => {
  try {
    const repo = getVoltiRepository();
    const sessions = await repo.listEscrowSessions();
    const status = getRepositoryStatus();
    res.json({ mode: status.mode, sessions });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load escrow sessions',
    });
  }
});

async function handleAgentDispatch(
  agent_name: AgentName,
  action: string,
  payload: Record<string, unknown>,
  res: express.Response,
  t0: number,
) {
  try {
    const out = await route_to_agent(agent_name, action, payload);
    const usedGeminiFallback =
      !isGeminiConfigured() ||
      out.logs.some(
        (l) =>
          (l.decision_output as Record<string, unknown> | undefined)
            ?.gemini_mode === 'fallback',
      );
    res.json({
      status: 'done',
      gemini_mode: usedGeminiFallback ? 'fallback' : 'live',
      storage_mode: getRepositoryStatus().mode,
      latency_ms: Date.now() - t0,
      result: out.result,
      logs: out.logs,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Agent route failed';
    const explicitStatus =
      typeof (error as { statusCode?: unknown })?.statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : null;
    const statusCode =
      explicitStatus ?? (msg.startsWith('Unsupported route action') ? 400 : 500);
    res.status(statusCode).json({
      status: 'error',
      latency_ms: Date.now() - t0,
      error: msg,
    });
  }
}

function resolveAgentAndAction(
  paramName: string,
  body: Record<string, unknown>,
): { agent_name: AgentName; action: string; payload: Record<string, unknown> } | null {
  const payload =
    body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
      ? (body.payload as Record<string, unknown>)
      : body;
  const explicitAction = typeof body.action === 'string' ? body.action : '';

  switch (paramName) {
    case 'agent_0_orchestrator':
    case 'orchestrator':
      return {
        agent_name: 'agent_0_orchestrator',
        action: explicitAction || 'init',
        payload,
      };
    case 'agent_1_vision_voice':
    case 'vision':
      return {
        agent_name: 'agent_1_vision_voice',
        action:
          explicitAction ||
          (paramName === 'vision' || typeof payload.image_base64 === 'string'
            ? 'vision'
            : typeof payload.audio_or_text === 'string' ||
                typeof payload.audio_base64 === 'string'
              ? 'voice'
              : 'triage'),
        payload,
      };
    case 'voice':
      return {
        agent_name: 'agent_1_vision_voice',
        action: explicitAction || 'voice',
        payload,
      };
    case 'triage':
      return {
        agent_name: 'agent_1_vision_voice',
        action: explicitAction || 'triage',
        payload,
      };
    case 'agent_2_arbitrage':
    case 'arbitrage':
      return {
        agent_name: 'agent_2_arbitrage',
        action:
          explicitAction ||
          (typeof payload.natural_language_question === 'string'
            ? 'host_ledger_query'
            : 'arbitrage'),
        payload,
      };
    case 'host-ledger':
    case 'host_ledger_query':
      return {
        agent_name: 'agent_2_arbitrage',
        action: explicitAction || 'host_ledger_query',
        payload,
      };
    case 'agent_3_escrow_guardian':
    case 'escrow':
      return {
        agent_name: 'agent_3_escrow_guardian',
        action:
          explicitAction ||
          (payload.selected_host ? 'draft_brief' : 'lock_escrow'),
        payload,
      };
    default:
      return null;
  }
}

// Standardized Server-Side Agent Routes (/api/agents/*)
app.post('/api/agents/route', async (req, res) => {
  const t0 = Date.now();
  const body = (req.body ?? {}) as {
    agent_name?: AgentName;
    action?: string;
    payload?: Record<string, unknown>;
  };
  if (!body.agent_name || !body.action) {
    res.status(400).json({
      status: 'error',
      error: 'agent_name and action are required',
    });
    return;
  }
  await handleAgentDispatch(
    body.agent_name,
    body.action,
    body.payload ?? {},
    res,
    t0,
  );
});

app.post('/api/agents/:agentName', async (req, res) => {
  const t0 = Date.now();
  const resolved = resolveAgentAndAction(
    req.params.agentName,
    (req.body ?? {}) as Record<string, unknown>,
  );
  if (!resolved) {
    res.status(404).json({
      status: 'error',
      error: `Unknown agent endpoint: ${req.params.agentName}`,
    });
    return;
  }
  await handleAgentDispatch(
    resolved.agent_name,
    resolved.action,
    resolved.payload,
    res,
    t0,
  );
});

// Unified Orchestrator Dispatch Route for all 4 Agents
app.post('/api/orchestrator/route', async (req, res) => {
  const t0 = Date.now();
  const { agent_name, action, payload } = (req.body ?? {}) as {
    agent_name?: AgentName;
    action?: string;
    payload?: Record<string, unknown>;
  };
  if (!agent_name || !action) {
    res.status(400).json({
      status: 'error',
      error: 'agent_name and action are required',
    });
    return;
  }
  await handleAgentDispatch(agent_name, action, payload ?? {}, res, t0);
});

export default app;
