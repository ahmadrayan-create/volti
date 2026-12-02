import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { AGENT_DISPLAY_ORDER } from '../../lib/agents/metadata';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../lib/types';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';
import type { ActiveNodesMap } from '../hooks/useVoltiDispatch';
import { JsonPayloadToggle } from './JsonPayloadToggle';
import { MicroGridRadar } from './MicroGridRadar';
import { TelemetryInspector } from './TelemetryInspector';

interface MissionControlDrawerProps {
  isOpen: boolean;
  onToggle: () => void;
  logs: AgentExecutionLog[];
  activeNodes: ActiveNodesMap;
  hosts: SolarHostWithFeeder[];
  feeders: DiscoFeeder[];
  sessions: EscrowSession[];
  riderZone?: string | null;
  riderRangeKm?: number | null;
  selectedHostId?: string | null;
}

interface NodeBadge {
  key: string;
  text: string;
  variant: 'emerald' | 'amber' | 'crimson' | 'neutral' | 'outlined';
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function buildAgentBadges(
  agentName: string,
  matchingLogs: AgentExecutionLog[],
  hosts: SolarHostWithFeeder[],
): NodeBadge[] {
  if (matchingLogs.length === 0) return [];
  const badges: NodeBadge[] = [];

  const appendConfidenceIfPresent = (
    out: Record<string, unknown> | null,
    keyPrefix: string,
  ) => {
    if (out && typeof out.confidence === 'number' && !Number.isNaN(out.confidence)) {
      badges.push({
        key: `${keyPrefix}-conf`,
        text: `${Math.round(out.confidence * 100)}% conf`,
        variant: 'neutral',
      });
    }
  };

  if (agentName === 'agent_0_orchestrator') {
    const latest = matchingLogs[matchingLogs.length - 1];
    const out = asRecord(latest?.decision_output);
    if (out && typeof out.target_agent === 'string' && out.target_agent) {
      badges.push({
        key: 'routed',
        text: `Routed → ${out.target_agent}`,
        variant: 'emerald',
      });
    }
    appendConfidenceIfPresent(out, 'a0');
    return badges;
  }

  if (agentName === 'agent_1_vision_voice') {
    const visionLog = [...matchingLogs]
      .reverse()
      .find((l) => l.tool_called === 'parse_dashboard_vision');
    const vOut = asRecord(visionLog?.decision_output);
    if (vOut && typeof vOut.soc_pct === 'number') {
      badges.push({
        key: 'soc',
        text: `${vOut.soc_pct}% SoC`,
        variant: vOut.soc_pct <= 20 ? 'crimson' : 'emerald',
      });
    }
    appendConfidenceIfPresent(vOut, 'v');

    const voiceLog = [...matchingLogs]
      .reverse()
      .find((l) => l.tool_called === 'transcribe_urdu_intent');
    const voOut = asRecord(voiceLog?.decision_output);
    if (
      voOut &&
      typeof voOut.origin_zone === 'string' &&
      typeof voOut.destination_zone === 'string'
    ) {
      badges.push({
        key: 'route',
        text: `${voOut.origin_zone} → ${voOut.destination_zone}`,
        variant: 'neutral',
      });
    }
    appendConfidenceIfPresent(voOut, 'vo');
    return badges;
  }

  if (agentName === 'agent_2_arbitrage') {
    const arbLog = [...matchingLogs]
      .reverse()
      .find((l) => l.tool_called === 'calculate_net_arbitrage_score');
    const aOut = asRecord(arbLog?.decision_output);
    if (aOut) {
      if (typeof aOut.excluded_count === 'number') {
        badges.push({
          key: 'excluded',
          text: `${aOut.excluded_count} excluded`,
          variant: aOut.excluded_count > 0 ? 'amber' : 'neutral',
        });
      }
      if (typeof aOut.selected_host_id === 'string') {
        const host = hosts.find((h) => h.id === aOut.selected_host_id);
        badges.push({
          key: 'host',
          text: host
            ? `${host.host_name.split('—')[0].trim()} · Rs ${host.price_per_kwh_pkr}/kWh`
            : aOut.selected_host_id.slice(0, 8),
          variant: 'emerald',
        });
      }
      appendConfidenceIfPresent(aOut, 'a2');
    } else {
      const ledgerLog = [...matchingLogs]
        .reverse()
        .find((l) => l.tool_called === 'query_host_ledger');
      const lOut = asRecord(ledgerLog?.decision_output);
      if (lOut && typeof lOut.host_name === 'string') {
        badges.push({
          key: 'ledger',
          text: `${lOut.host_name.split('—')[0].trim()} ledger`,
          variant: 'emerald',
        });
      }
      appendConfidenceIfPresent(lOut, 'l2');
    }
    return badges;
  }

  if (agentName === 'agent_3_escrow_guardian') {
    const pinLog = [...matchingLogs].reverse().find((l) => {
      const out = asRecord(l.decision_output);
      return out && (typeof out.unlock_pin === 'string' || typeof out.new_pin === 'string');
    });
    const pinOut = asRecord(pinLog?.decision_output);
    const pinVal =
      (typeof pinOut?.unlock_pin === 'string' && pinOut.unlock_pin) ||
      (typeof pinOut?.new_pin === 'string' && pinOut.new_pin) ||
      null;
    if (pinVal) {
      badges.push({
        key: 'pin',
        text: `PIN ${pinVal}`,
        variant: 'emerald',
      });
    }

    const rerouteLog = [...matchingLogs]
      .reverse()
      .find((l) => l.tool_called === 'trigger_autonomous_reroute');
    const rOut = asRecord(rerouteLog?.decision_output);
    if (rOut) {
      if (rOut.outcome === 'hybrid_survived') {
        badges.push({
          key: 'declined',
          text: `Outage declined · ${String(rOut.feeder_code ?? 'hybrid')} safe`,
          variant: 'outlined',
        });
      } else if (rOut.outcome === 'rerouted') {
        const backup =
          typeof rOut.backup_host_id === 'string'
            ? hosts.find((h) => h.id === rOut.backup_host_id)
            : undefined;
        badges.push({
          key: 'rerouted',
          text: `Rerouted → ${backup ? backup.host_name.split('—')[0].trim() : 'Backup'}`,
          variant: 'amber',
        });
      } else if (
        rOut.outcome === 'refunded_no_backup' ||
        rOut.outcome === 'earthing_fault_refunded' ||
        rOut.status === 'refunded'
      ) {
        badges.push({
          key: 'refunded',
          text: `Refunded Rs ${Number(rOut.refunded_pkr ?? 0).toFixed(0)}`,
          variant: 'crimson',
        });
      }
    }

    const latestOut = asRecord(matchingLogs[matchingLogs.length - 1]?.decision_output);
    appendConfidenceIfPresent(latestOut, 'a3');
  }

  return badges;
}

const BADGE_CLASSES: Record<NodeBadge['variant'], string> = {
  emerald:
    'border border-[var(--volti-emerald)]/45 bg-[var(--volti-emerald)]/15 text-[var(--volti-emerald)]',
  amber:
    'border border-[var(--volti-amber)]/45 bg-[var(--volti-amber)]/15 text-[var(--volti-amber)]',
  crimson:
    'border border-[var(--volti-crimson)]/45 bg-[var(--volti-crimson)]/15 text-[var(--volti-crimson)]',
  neutral:
    'border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink)]',
  outlined:
    'border border-[var(--volti-emerald)] bg-transparent text-[var(--volti-emerald)]',
};

export function MissionControlDrawer({
  isOpen,
  onToggle,
  logs,
  activeNodes,
  hosts,
  feeders,
  sessions,
  riderZone,
  riderRangeKm,
  selectedHostId,
}: MissionControlDrawerProps) {
  const { t, language } = useVoltiPreferences();

  const latestWatchdogLog = [...logs]
    .reverse()
    .find((l) => l.tool_called === 'watchdog_scan');
  const watchdogOut = asRecord(latestWatchdogLog?.decision_output);
  const watchdogCheckedAt =
    (typeof watchdogOut?.checked_at === 'string' && watchdogOut.checked_at) ||
    latestWatchdogLog?.created_at ||
    null;
  const watchdogTime = watchdogCheckedAt
    ? new Date(watchdogCheckedAt).toLocaleTimeString('en-GB', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;
  const watchdogCheckedCount =
    typeof watchdogOut?.checked_count === 'number' ? watchdogOut.checked_count : 0;
  const watchdogReroutedCount =
    typeof watchdogOut?.rerouted_count === 'number' ? watchdogOut.rerouted_count : 0;

  return (
    <section
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      aria-label="Live Agent Mission Control and Telemetry Inspector"
      className="border-t border-[var(--volti-border)] bg-[var(--volti-surface)]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-[56px] items-center justify-between gap-4 py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="font-display text-sm font-bold text-[var(--volti-ink)]">
              {t.wsDTitle}
            </h2>
            <span className="text-xs text-[var(--volti-ink-muted)]">
              <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                {logs.length}
              </span>{' '}
              {t.logsRecorded}
            </span>
            <span className="text-[var(--volti-ink-muted)]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
              {watchdogTime
                ? `Last check: ${watchdogTime} ${watchdogCheckedCount} sessions checked ${watchdogReroutedCount} rerouted`
                : 'Last check: --'}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isOpen}
            aria-label={isOpen ? t.collapseDrawer : t.inspectPipeline}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap shrink-0 transition-colors hover:border-[var(--volti-border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            <span>{isOpen ? t.collapseDrawer : t.inspectPipeline}</span>
            {isOpen ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {isOpen && (
          <div className="space-y-5 border-t border-[var(--volti-border)] py-5">
            {/* 4-Node Horizontal Stepper (Orchestrator -> Agent 1 -> Agent 2 -> Agent 3) */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              {AGENT_DISPLAY_ORDER.map((agent, index) => {
                const matchingLogs = logs.filter((l) => l.agent_name === agent.name);
                const latestLog = matchingLogs[matchingLogs.length - 1];
                const nodeState = activeNodes[agent.name];
                const effectiveStatus =
                  nodeState.status !== 'idle'
                    ? nodeState.status
                    : latestLog
                      ? 'done'
                      : 'idle';
                const realBadges = buildAgentBadges(agent.name, matchingLogs, hosts);

                const statusBadgeColor =
                  effectiveStatus === 'running'
                    ? 'text-[var(--volti-amber)]'
                    : effectiveStatus === 'done'
                      ? 'text-[var(--volti-emerald)]'
                      : effectiveStatus === 'error'
                        ? 'text-[var(--volti-crimson)]'
                        : 'text-[var(--volti-ink-muted)]';

                return (
                  <div
                    key={agent.name}
                    className="relative flex flex-col justify-between rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-bold uppercase ${statusBadgeColor}`}>
                          {effectiveStatus}
                          {(latestLog?.fallback ||
                            asRecord(latestLog?.decision_output)?.gemini_mode === 'fallback') && (
                            <span className="ml-1.5 rounded border border-[var(--volti-amber)]/45 bg-[var(--volti-amber)]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--volti-amber)]">
                              local
                            </span>
                          )}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[var(--volti-ink-muted)]">
                          {nodeState.latency_ms ?? latestLog?.latency_ms ?? '—'} ms
                        </span>
                      </div>
                      <h3 className="font-display text-xs font-bold text-[var(--volti-ink)]">
                        {agent.title}
                      </h3>
                      <p className="text-[11px] leading-snug text-[var(--volti-ink-muted)]">
                        {latestLog?.reasoning_summary ?? agent.role}
                      </p>

                      {realBadges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {realBadges.map((b) => (
                            <span
                              key={b.key}
                              className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono-tabular text-[11px] font-semibold ${BADGE_CLASSES[b.variant]}`}
                            >
                              {b.text}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-mono-tabular text-[11px] text-[var(--volti-ink-muted)]">
                        {matchingLogs.length} calls
                      </span>
                      {(nodeState.rawPayload || latestLog?.decision_output) && (
                        <JsonPayloadToggle
                          payload={nodeState.rawPayload ?? latestLog?.decision_output}
                        />
                      )}
                    </div>

                    {index < AGENT_DISPLAY_ORDER.length - 1 && (
                      <ArrowRight
                        className="hidden md:block absolute -right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--volti-ink-muted)] bg-[var(--volti-surface)] rounded-full"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <TelemetryInspector logs={logs} />
              </div>
              <div className="lg:col-span-6">
                <MicroGridRadar
                  hosts={hosts}
                  feeders={feeders}
                  sessions={sessions}
                  logs={logs}
                  riderZone={riderZone}
                  riderRangeKm={riderRangeKm}
                  selectedHostId={selectedHostId}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
