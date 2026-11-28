import { useState } from 'react';
import { ChevronDown, ChevronUp, ArrowRight, Code2 } from 'lucide-react';
import { AGENT_DISPLAY_ORDER } from '../../lib/agents/metadata';
import type { AgentName } from '../../lib/agents/types';
import type { AgentExecutionLog } from '../../lib/types';
import type { ActiveNodesMap } from '../hooks/useVoltiDispatch';

interface MissionControlDrawerProps {
  isOpen: boolean;
  onToggle: () => void;
  logs: AgentExecutionLog[];
  activeNodes: ActiveNodesMap;
}

export function MissionControlDrawer({
  isOpen,
  onToggle,
  logs,
  activeNodes,
}: MissionControlDrawerProps) {
  const [expandedJsonNode, setExpandedJsonNode] = useState<AgentName | null>(null);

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
              4-node execution stepper ·{' '}
              <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                {logs.length}
              </span>{' '}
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

                const isJsonOpen = expandedJsonNode === agent.name;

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
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedJsonNode(isJsonOpen ? null : agent.name)
                            }
                            className="inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-emerald)]"
                          >
                            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isJsonOpen
                                ? 'Hide Raw JSON Payload'
                                : 'View Raw JSON Payload'}
                            </span>
                          </button>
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

            {/* Raw JSON Payload Inspector when toggled on a node */}
            {expandedJsonNode && (
              <div className="mt-4 rounded-xl border border-[var(--volti-emerald)]/40 bg-[var(--volti-bg)] p-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--volti-border)]">
                  <span className="font-mono-tabular text-xs font-bold text-[var(--volti-emerald)]">
                    Raw Structured Output · {expandedJsonNode}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedJsonNode(null)}
                    className="text-xs font-semibold text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]"
                  >
                    Close
                  </button>
                </div>
                <pre className="mt-2 max-h-64 overflow-auto font-mono-tabular text-[11px] leading-relaxed text-[var(--volti-ink)]">
                  {JSON.stringify(
                    activeNodes[expandedJsonNode].rawPayload ??
                      logs
                        .filter((l) => l.agent_name === expandedJsonNode)
                        .slice(-1)[0]?.decision_output ??
                      {},
                    null,
                    2,
                  )}
                </pre>
              </div>
            )}

            {/* Live Execution Log Feed from agent_execution_logs */}
            <div className="mt-4 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
              {logs.length === 0 ? (
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-[var(--volti-ink)]">
                    Awaiting agent execution events from{' '}
                    <span className="font-mono-tabular">agent_execution_logs</span>.
                  </p>
                  <p className="text-xs text-[var(--volti-ink-muted)]">
                    Run a dispatch in Workspace A to stream live tool traces and measured latencies here.
                  </p>
                </div>
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {[...logs].reverse().map((entry) => {
                    const outStatus =
                      typeof entry.decision_output?.status === 'string'
                        ? entry.decision_output.status
                        : 'done';
                    return (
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
                            {entry.tool_called}()
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              outStatus === 'error'
                                ? 'text-[var(--volti-crimson)]'
                                : outStatus === 'running'
                                  ? 'text-[var(--volti-amber)]'
                                  : 'text-[var(--volti-emerald)]'
                            }`}
                          >
                            {outStatus}
                          </span>
                        </div>
                        <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                          {entry.latency_ms}ms
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
