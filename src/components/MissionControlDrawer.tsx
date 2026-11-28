import { ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { AGENT_DISPLAY_ORDER } from '../../lib/agents/metadata';
import type { AgentExecutionLog } from '../../lib/types';

interface MissionControlDrawerProps {
  isOpen: boolean;
  onToggle: () => void;
  logs: AgentExecutionLog[];
}

export function MissionControlDrawer({
  isOpen,
  onToggle,
  logs,
}: MissionControlDrawerProps) {
  return (
    <section
      aria-label="Live Agent Mission Control and Telemetry Inspector"
      className="border-t border-[var(--volti-border)] bg-[var(--volti-surface)]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-[52px] items-center justify-between gap-4 py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="font-display text-sm font-bold text-[var(--volti-ink)]">
              Workspace D: Live Agent Mission Control
            </h2>
            <span className="text-xs text-[var(--volti-ink-muted)]">
              4-node execution stepper · {logs.length}{' '}
              {logs.length === 1 ? 'log' : 'logs'} recorded
            </span>
          </div>

          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isOpen}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap shrink-0 transition-colors hover:border-[var(--volti-border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            <span>{isOpen ? 'Collapse Drawer' : 'Inspect Pipeline'}</span>
            {isOpen ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {isOpen && (
          <div className="border-t border-[var(--volti-border)] py-5">
            {/* 4-node horizontal stepper: Orchestrator -> Agent 1 -> Agent 2 -> Agent 3 */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              {AGENT_DISPLAY_ORDER.map((agent, index) => {
                const matchingLogs = logs.filter((l) => l.agent_name === agent.name);
                const latestLog = matchingLogs[matchingLogs.length - 1];
                const nodeStatus = latestLog ? 'done' : 'idle';

                return (
                  <div key={agent.name} className="relative flex items-stretch gap-2">
                    <div className="flex-1 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--volti-ink-muted)]">
                        <span className="font-mono-tabular font-semibold">
                          Node {index}
                        </span>
                        <span
                          className={`font-semibold ${
                            nodeStatus === 'done'
                              ? 'text-[var(--volti-emerald)]'
                              : 'text-[var(--volti-ink-muted)]'
                          }`}
                        >
                          {nodeStatus === 'done' ? 'Recorded' : 'Idle'}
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

                      <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--volti-ink-muted)]">
                        <span>Latency</span>
                        <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                          {latestLog ? `${latestLog.latency_ms} ms` : '-- ms'}
                        </span>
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

            {/* Empty state ready for agent_execution_logs in Prompts 2-4 */}
            <div className="mt-4 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
              {logs.length === 0 ? (
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-[var(--volti-ink)]">
                    Awaiting agent execution events from{' '}
                    <span className="font-mono-tabular">agent_execution_logs</span>.
                  </p>
                  <p className="text-xs text-[var(--volti-ink-muted)]">
                    Live Gemini tool traces and millisecond latency records will stream here in Prompts 2–4.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {logs.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--volti-border)] pb-2 text-xs last:border-b-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular font-semibold text-[var(--volti-emerald)]">
                          Step {entry.step_order}
                        </span>
                        <span className="font-semibold text-[var(--volti-ink)]">
                          {entry.agent_name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-[var(--volti-ink-muted)]">
                          {entry.tool_called}
                        </span>
                      </div>
                      <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                        {entry.latency_ms} ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
