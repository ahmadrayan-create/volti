import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { AGENT_DISPLAY_ORDER } from '../../lib/agents/metadata';
import type { AgentExecutionLog } from '../../lib/types';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';
import { JsonPayloadToggle } from './JsonPayloadToggle';

interface TelemetryInspectorProps {
  logs: AgentExecutionLog[];
}

function extractConfidence(decisionOutput: Record<string, unknown> | undefined): number | null {
  if (!decisionOutput) return null;
  if (typeof decisionOutput.confidence === 'number') {
    return decisionOutput.confidence;
  }
  const nestedOutput = decisionOutput.output;
  if (
    nestedOutput &&
    typeof nestedOutput === 'object' &&
    'confidence' in nestedOutput &&
    typeof (nestedOutput as { confidence?: unknown }).confidence === 'number'
  ) {
    return (nestedOutput as { confidence: number }).confidence;
  }
  return null;
}

export function TelemetryInspector({ logs }: TelemetryInspectorProps) {
  const { t } = useVoltiPreferences();
  const [searchQuery, setSearchQuery] = useState('');
  const [agentFilter, setAgentFilter] = useState<string>('all');
  const [sessionFilter, setSessionFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const distinctSessionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const log of logs) {
      if (log.session_id) ids.add(log.session_id);
    }
    return Array.from(ids);
  }, [logs]);

  // Live summary strip metrics computed directly from agent_execution_logs
  const metrics = useMemo(() => {
    const completedLogs = logs.filter((l) => l.decision_output?.status !== 'running');
    const avgByAgent = AGENT_DISPLAY_ORDER.map((agent) => {
      const agentLogs = completedLogs.filter(
        (l) => l.agent_name === agent.name && l.latency_ms > 0,
      );
      const avgMs =
        agentLogs.length > 0
          ? Math.round(
              agentLogs.reduce((acc, item) => acc + item.latency_ms, 0) / agentLogs.length,
            )
          : null;
      return {
        agentName: agent.name,
        shortLabel:
          agent.name === 'agent_0_orchestrator'
            ? 'A0'
            : agent.name === 'agent_1_vision_voice'
              ? 'A1'
              : agent.name === 'agent_2_arbitrage'
                ? 'A2'
                : 'A3',
        avgMs,
      };
    });

    let lowestConfidence: number | null = null;
    for (const log of logs) {
      const conf = extractConfidence(log.decision_output);
      if (conf !== null && (lowestConfidence === null || conf < lowestConfidence)) {
        lowestConfidence = conf;
      }
    }

    return {
      avgByAgent,
      lowestConfidence,
      totalToolCalls: completedLogs.length,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const startMs = startDate ? Date.parse(startDate) : null;
    const endMs = endDate ? Date.parse(endDate) + 86399999 : null;

    return [...logs]
      .reverse()
      .filter((entry) => {
        if (agentFilter !== 'all' && entry.agent_name !== agentFilter) {
          return false;
        }
        if (sessionFilter === 'pre_session' && entry.session_id !== null) {
          return false;
        }
        if (
          sessionFilter !== 'all' &&
          sessionFilter !== 'pre_session' &&
          entry.session_id !== sessionFilter
        ) {
          return false;
        }
        const createdMs = Date.parse(entry.created_at);
        if (startMs && !Number.isNaN(startMs) && createdMs < startMs) {
          return false;
        }
        if (endMs && !Number.isNaN(endMs) && createdMs > endMs) {
          return false;
        }
        if (query) {
          const hay = [
            entry.agent_name,
            entry.tool_called,
            entry.input_summary,
            entry.session_id ?? '',
            JSON.stringify(entry.decision_output ?? {}),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
  }, [agentFilter, endDate, logs, searchQuery, sessionFilter, startDate]);

  const handleExportJudgeTrace = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      rubric_criterion: 'Use of Agents (DevFest Pakistan 2026 Buildathon)',
      platform: 'VOLTI — Autonomous Solar-to-EV Micro-Grid Broker',
      filters_applied: {
        agent: agentFilter,
        session: sessionFilter,
        search: searchQuery || null,
      },
      summary: metrics,
      total_steps_exported: filteredLogs.length,
      execution_trace: [...filteredLogs].reverse(),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `volti-judge-trace-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
      {/* Header + Export Judge Trace CTA */}
      <div className="flex flex-col gap-3 border-b border-[var(--volti-border)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--volti-ink)]">
            {t.telemetryInspectorTitle}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--volti-ink-muted)]">
            {t.exportJudgeCaption}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportJudgeTrace}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/12 px-4 py-2 text-xs font-bold text-[var(--volti-emerald)] whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--volti-emerald)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{t.exportJudgeTrace}</span>
        </button>
      </div>

      {/* Live Confidence / Latency Summary Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-[var(--volti-ink-muted)]">
            {t.avgLatencyStrip}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-xs font-bold text-[var(--volti-ink)]">
            {metrics.avgByAgent.map((item) => (
              <span key={item.agentName}>
                {item.shortLabel}:{' '}
                <span className="text-[var(--volti-emerald)]">
                  {item.avgMs !== null ? `${item.avgMs}ms` : '--'}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-[var(--volti-ink-muted)]">
            {t.lowestConfidenceLabel}
          </p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-[var(--volti-ink)]">
            {metrics.lowestConfidence !== null
              ? `${Math.round(metrics.lowestConfidence * 100)}% (${metrics.lowestConfidence.toFixed(2)})`
              : '--'}
          </p>
        </div>

        <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-[var(--volti-ink-muted)]">
            {t.totalToolCallsLabel}
          </p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-[var(--volti-emerald)]">
            {metrics.totalToolCalls}
          </p>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--volti-ink-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchLogsPlaceholder}
            aria-label={t.searchLogsPlaceholder}
            className="min-h-[44px] w-full rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] pl-9 pr-3 text-xs text-[var(--volti-ink)] placeholder:text-[var(--volti-ink-muted)] focus:border-[var(--volti-emerald)] focus:outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            aria-label="Filter logs by agent name"
            className="min-h-[44px] w-full rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-3 text-xs font-semibold text-[var(--volti-ink)] focus:border-[var(--volti-emerald)] focus:outline-none"
          >
            <option value="all">{t.filterAllAgents}</option>
            {AGENT_DISPLAY_ORDER.map((a) => (
              <option key={a.name} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            aria-label="Filter logs by session ID"
            className="min-h-[44px] w-full rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-3 text-xs font-semibold text-[var(--volti-ink)] focus:border-[var(--volti-emerald)] focus:outline-none"
          >
            <option value="all">{t.filterAllSessions}</option>
            <option value="pre_session">{t.filterPreSession}</option>
            {distinctSessionIds.map((id) => (
              <option key={id} value={id}>
                {id.slice(0, 8)}…
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5 md:col-span-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label={t.startDateLabel}
            title={t.startDateLabel}
            className="min-h-[44px] w-full rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-2 text-[11px] font-mono-tabular text-[var(--volti-ink)] focus:border-[var(--volti-emerald)] focus:outline-none"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label={t.endDateLabel}
            title={t.endDateLabel}
            className="min-h-[44px] w-full rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-2 text-[11px] font-mono-tabular text-[var(--volti-ink)] focus:border-[var(--volti-emerald)] focus:outline-none"
          />
        </div>
      </div>

      {/* Expandable Log Table */}
      {filteredLogs.length === 0 ? (
        <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-4 py-5 text-xs text-[var(--volti-ink-muted)]">
          Awaiting matching entries in <span className="font-mono-tabular">agent_execution_logs</span>. Run a dispatch or host ledger query to stream live tool traces here.
        </div>
      ) : (
        <div className="max-h-72 overflow-auto rounded-lg border border-[var(--volti-border)]">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Step</th>
                <th className="px-3 py-2.5 font-semibold">Agent</th>
                <th className="px-3 py-2.5 font-semibold">Tool</th>
                <th className="px-3 py-2.5 font-semibold">Summary</th>
                <th className="px-3 py-2.5 font-semibold text-right">Latency</th>
                <th className="px-3 py-2.5 font-semibold text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--volti-border)]">
              {filteredLogs.map((entry) => {
                const statusVal =
                  typeof entry.decision_output?.status === 'string'
                    ? entry.decision_output.status
                    : 'done';
                return (
                  <tr
                    key={entry.id}
                    className="align-top bg-[var(--volti-surface)] hover:bg-[var(--volti-surface-alt)]/50"
                  >
                    <td className="px-3 py-2.5 font-mono-tabular font-bold text-[var(--volti-emerald)] whitespace-nowrap">
                      #{entry.step_order}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular font-semibold text-[var(--volti-ink)] whitespace-nowrap">
                      {entry.agent_name}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[var(--volti-ink)] whitespace-nowrap">
                      <span>{entry.tool_called}()</span>
                      <span
                        className={`ml-2 font-sans font-semibold ${
                          statusVal === 'error'
                            ? 'text-[var(--volti-crimson)]'
                            : statusVal === 'running'
                              ? 'text-[var(--volti-amber)]'
                              : 'text-[var(--volti-emerald)]'
                        }`}
                      >
                        {statusVal}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--volti-ink-muted)] max-w-xs">
                      <p className="truncate" title={entry.input_summary}>
                        {entry.input_summary}
                      </p>
                      {entry.session_id && (
                        <p className="mt-0.5 font-mono-tabular text-[10px]">
                          session: {entry.session_id.slice(0, 8)}…
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold text-[var(--volti-ink)] whitespace-nowrap">
                      {entry.latency_ms}ms
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <JsonPayloadToggle
                        compact
                        title={`${entry.agent_name} · ${entry.tool_called}()`}
                        payload={entry.decision_output}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
