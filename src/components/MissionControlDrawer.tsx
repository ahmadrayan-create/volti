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
            {/* Headline View: 4-Node Horizontal Stepper (Orchestrator -> Agent 1 -> Agent 2 -> Agent 3) */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              {AGENT_DISPLAY_ORDER.map((agent, index) => {
                const matchingLogs = logs.filter((l) => l.agent_name === agent.name);
                const latestDoneLog = [...matchingLogs]
                  .reverse()
                  .find((l) => l.latency_ms > 0);
                const latestLog = latestDoneLog ?? matchingLogs[matchingLogs.length - 1];

                const nodeState = activeNodes[agent.name];
                const effectiveStatus =
                  nodeState.status !== 'idle'
                    ? nodeState.status
                    : latestLog
                      ? 'done'
                      : 'idle';
                const effectiveLatency =
                  nodeState.latency_ms ?? (latestLog ? latestLog.latency_ms : null);
                const payloadToInspect =
                  nodeState.rawPayload ?? latestLog?.decision_output ?? null;

                const statusLabel =
                  effectiveStatus === 'running'
                    ? 'Running'
                    : effectiveStatus === 'done'
                      ? 'Done'
                      : effectiveStatus === 'error'
                        ? 'Error'
                        : 'Idle';

                const statusColor =
                  effectiveStatus === 'running'
                    ? 'text-[var(--volti-amber)]'
                    : effectiveStatus === 'done'
                      ? 'text-[var(--volti-emerald)]'
                      : effectiveStatus === 'error'
                        ? 'text-[var(--volti-crimson)]'
                        : 'text-[var(--volti-ink-muted)]';

                return (
                  <div key={agent.name} className="relative flex items-stretch gap-2">
                    <div className="flex flex-1 flex-col justify-between rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-[var(--volti-ink-muted)]">
                          <span className="font-mono-tabular font-semibold">
                            Node {index}
                          </span>
                          <span className={`font-semibold ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>

                        <p className="mt-1.5 font-display text-sm font-bold text-[var(--volti-ink)]">
                          {agent.displayName}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--volti-ink-muted)]">
                          {agent.layer}
                        </p>

                        <div className="mt-3 border-t border-[var(--volti-border)] pt-2.5 text-xs text-[var(--volti-ink-muted)]">
                          <span>Tools: </span>
                          <span className="font-mono-tabular text-[var(--volti-ink)]">
                            {agent.tools.join(', ')}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 space-y-2 border-t border-[var(--volti-border)] pt-2.5">
                        <div className="flex items-center justify-between text-xs text-[var(--volti-ink-muted)]">
                          <span>Latency</span>
                          <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                            {effectiveLatency !== null ? `${effectiveLatency}ms` : '-- ms'}
                          </span>
                        </div>

                        {payloadToInspect !== null && (
                          <JsonPayloadToggle
                            title={`Raw Structured Output · ${agent.name}`}
                            payload={payloadToInspect}
                          />
                        )}
                      </div>
                    </div>

                    {index < AGENT_DISPLAY_ORDER.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="hidden items-center justify-center text-[var(--volti-ink-muted)] md:flex"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Upgraded Mission Control Instrument Panel: <MicroGridRadar> + <TelemetryInspector> */}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              <div className="xl:col-span-5">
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
              <div className="xl:col-span-7">
                <TelemetryInspector logs={logs} />
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
