import { useMemo, useState } from 'react';
import type { AgentExecutionLog } from '../../lib/types';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';
import { JsonPayloadToggle } from './JsonPayloadToggle';

interface TelemetryInspectorProps {
  logs: AgentExecutionLog[];
}

export function TelemetryInspector({ logs }: TelemetryInspectorProps) {
  const { t } = useVoltiPreferences();
  const [tab, setTab] = useState<'pipeline' | 'json'>('pipeline');

  const stats = useMemo(() => {
    const count = logs.length;
    const totalLatency = logs.reduce((acc, l) => acc + (l.latency_ms || 0), 0);
    const avgLatency = count > 0 ? Math.round(totalLatency / count) : 0;
    const estTokens = logs.reduce((acc, l) => {
      const len =
        (l.reasoning_summary?.length ?? 0) +
        JSON.stringify(l.decision_output ?? {}).length;
      return acc + Math.max(40, Math.round(len / 4));
    }, 0);
    return { count, avgLatency, estTokens };
  }, [logs]);

  const reversedLogs = useMemo(() => [...logs].reverse().slice(0, 24), [logs]);

  return (
    <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--volti-border)] pb-3">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--volti-ink)]">
            {t.telemetryInspectorTitle}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-3 font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
            <span>
              {t.inspectorAgentCalls}:{' '}
              <strong className="text-[var(--volti-ink)]">{stats.count}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.inspectorAvgLatency}:{' '}
              <strong className="text-[var(--volti-ink)]">{stats.avgLatency} ms</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.inspectorTotalTokens}:{' '}
              <strong className="text-[var(--volti-emerald)]">{stats.estTokens} tok</strong>
            </span>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)] p-1">
          <button
            type="button"
            onClick={() => setTab('pipeline')}
            className={`min-h-[44px] rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'pipeline'
                ? 'bg-[var(--volti-emerald-fill)] text-white'
                : 'text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]'
            }`}
          >
            {t.inspectorTabPipeline}
          </button>
          <button
            type="button"
            onClick={() => setTab('json')}
            className={`min-h-[44px] rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'json'
                ? 'bg-[var(--volti-emerald-fill)] text-white'
                : 'text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]'
            }`}
          >
            {t.inspectorTabJson}
          </button>
        </div>
      </div>

      {reversedLogs.length === 0 ? (
        <p className="text-xs text-[var(--volti-ink-muted)]">
          No agent tool calls logged yet. Run Dispatch or launch Full Demo to trace Agents 0–3 in real time.
        </p>
      ) : tab === 'pipeline' ? (
        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {reversedLogs.map((log) => (
            <div
              key={log.id}
              className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)] p-3 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono-tabular font-bold text-[var(--volti-emerald)]">
                  {log.agent_name} · {log.tool_called}()
                  {(log.fallback ||
                    (log.decision_output as Record<string, unknown> | undefined)?.gemini_mode ===
                      'fallback') && (
                    <span className="ml-1.5 rounded border border-[var(--volti-amber)]/40 bg-[var(--volti-amber)]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--volti-amber)]">
                      local
                    </span>
                  )}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--volti-ink-muted)]">
                  {log.latency_ms} ms · {new Date(log.created_at).toLocaleTimeString()}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--volti-ink)]">
                {log.reasoning_summary}
              </p>
              <JsonPayloadToggle payload={log.decision_output} label="Output" />
            </div>
          ))}
        </div>
      ) : (
        <pre className="max-h-72 overflow-auto rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)] p-3 font-mono-tabular text-[11px] text-[var(--volti-ink)]">
          {JSON.stringify(reversedLogs, null, 2)}
        </pre>
      )}
    </div>
  );
}
