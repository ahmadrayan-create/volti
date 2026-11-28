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
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-bold uppercase ${statusBadgeColor}`}>
                          {effectiveStatus}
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
