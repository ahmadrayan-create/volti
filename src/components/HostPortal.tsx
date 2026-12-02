import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Power,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  HOST_MAX_TARIFF_PKR,
  HOST_MIN_TARIFF_PKR,
  HOST_SHARE_RATE,
  NEPRA_NET_BILLING_PKR,
} from '../../lib/config';
import type { HostLedgerQueryResult } from '../../lib/agents/orchestratorRunner';
import type { AgentName, AgentStepStatus } from '../../lib/agents/types';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../lib/types';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';
import { NepraArbitrageChart } from './NepraArbitrageChart';

interface HostPortalProps {
  hosts: SolarHostWithFeeder[];
  feeders: DiscoFeeder[];
  sessions: EscrowSession[];
  storageMode: 'supabase' | 'in_memory_fallback' | 'loading';
  preferredHostId?: string | null;
  onHostUpdated: (updatedHost: SolarHostWithFeeder) => void;
  onLogsAppended: (newLogs: AgentExecutionLog[]) => void;
  onNodeStatusChange: (
    agent: AgentName,
    update: { status: AgentStepStatus; latency_ms?: number | null; rawPayload?: unknown },
  ) => void;
}

const NEPRA_RATE = NEPRA_NET_BILLING_PKR;

const PLACEHOLDER_QUESTIONS = [
  'How much extra did I earn this week vs. selling to MEPCO?',
  'Is hafte mujhe MEPCO se kitna zyada mila?',
  'اس ہفتے مجھے میپکو کے مقابلے میں کتنا اضافی منافع ملا؟',
];

const QUICK_LEDGER_PROMPTS = [
  'How much extra did I earn this week vs. selling to MEPCO?',
  'Is hafte mujhe MEPCO se kitna zyada mila?',
  'اس ہفتے مجھے نیپرا سے کتنا زیادہ منافع ہوا؟',
];

export function HostPortal({
  hosts,
  feeders,
  sessions,
  storageMode,
  preferredHostId,
  onHostUpdated,
  onLogsAppended,
  onNodeStatusChange,
}: HostPortalProps) {
  const { t, language } = useVoltiPreferences();
  const [selectedHostId, setSelectedHostId] = useState<string>(
    () => preferredHostId ?? hosts[0]?.id ?? '11111111-1111-4111-8111-111111111101',
  );
  const [isSavingOutlet, setIsSavingOutlet] = useState(false);
  const [outletError, setOutletError] = useState<string | null>(null);

  const [ledgerQuestion, setLedgerQuestion] = useState('');
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isQueryingLedger, setIsQueryingLedger] = useState(false);
  const [ledgerResult, setLedgerResult] = useState<HostLedgerQueryResult | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  useEffect(() => {
    if (preferredHostId && hosts.some((h) => h.id === preferredHostId)) {
      setSelectedHostId(preferredHostId);
    }
  }, [hosts, preferredHostId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % PLACEHOLDER_QUESTIONS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  const selectedHost = useMemo(
    () => hosts.find((h) => h.id === selectedHostId) ?? hosts[0] ?? null,
    [hosts, selectedHostId],
  );

  const [draftRate, setDraftRate] = useState<number>(
    selectedHost?.price_per_kwh_pkr ?? 24,
  );

  useEffect(() => {
    if (selectedHost) {
      setDraftRate(selectedHost.price_per_kwh_pkr);
      setLedgerResult(null);
      setLedgerError(null);
    }
  }, [selectedHost?.id, selectedHost?.price_per_kwh_pkr]);

  const persistHostPatch = async (
    hostId: string,
    patch: { is_available?: boolean; price_per_kwh_pkr?: number },
  ) => {
    setIsSavingOutlet(true);
    setOutletError(null);
    try {
      const res = await fetch(`/api/hosts/${encodeURIComponent(hostId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const body = (await res.json()) as {
        host?: SolarHostWithFeeder;
        error?: string;
      };
      if (!res.ok || !body.host) {
        throw new Error(body.error || 'Failed to save host outlet update');
      }
      onHostUpdated(body.host);
    } catch (err) {
      setOutletError(
        err instanceof Error ? err.message : 'Failed to update host settings',
      );
    } finally {
      setIsSavingOutlet(false);
    }
  };

  const handleToggleAvailability = () => {
    if (!selectedHost) return;
    const nextAvailable = !selectedHost.is_available;
    onHostUpdated({ ...selectedHost, is_available: nextAvailable });
    void persistHostPatch(selectedHost.id, { is_available: nextAvailable });
  };

  const handleRateChange = (nextRateRaw: number) => {
    if (!selectedHost || Number.isNaN(nextRateRaw)) return;
    const clamped = Math.min(
      HOST_MAX_TARIFF_PKR,
      Math.max(HOST_MIN_TARIFF_PKR, Number(nextRateRaw.toFixed(2))),
    );
    setDraftRate(clamped);
    onHostUpdated({ ...selectedHost, price_per_kwh_pkr: clamped });
  };

  const handleRateCommit = () => {
    if (!selectedHost) return;
    void persistHostPatch(selectedHost.id, { price_per_kwh_pkr: draftRate });
  };

  const handleRunLedgerQuery = async (questionOverride?: string) => {
    if (!selectedHost) return;
    const questionText = (questionOverride ?? ledgerQuestion).trim();
    if (!questionText) return;

    setIsQueryingLedger(true);
    setLedgerError(null);
    onNodeStatusChange('agent_2_arbitrage', { status: 'running' });

    try {
      const res = await fetch('/api/orchestrator/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_name: 'agent_2_arbitrage',
          action: 'host_ledger_query',
          step_order: 2,
          payload: {
            host_id: selectedHost.id,
            natural_language_question: questionText,
          },
        }),
      });

      const body = (await res.json()) as {
        status: 'done' | 'error';
        latency_ms?: number;
        result?: HostLedgerQueryResult;
        error?: string;
        logs?: AgentExecutionLog[];
      };

      if (body.logs && body.logs.length > 0) {
        onLogsAppended(body.logs);
      }

      if (!res.ok || body.status === 'error' || !body.result) {
        onNodeStatusChange('agent_2_arbitrage', {
          status: 'error',
          latency_ms: body.latency_ms ?? null,
          rawPayload: body,
        });
        throw new Error(body.error || 'Agent 2 ledger query failed');
      }

      onNodeStatusChange('agent_2_arbitrage', {
        status: 'done',
        latency_ms: body.latency_ms ?? 1,
        rawPayload: body.result,
      });
      setLedgerResult(body.result);
    } catch (err) {
      setLedgerError(
        err instanceof Error ? err.message : 'Unable to query Agent 2 ledger',
      );
    } finally {
      setIsQueryingLedger(false);
    }
  };

  const hostSessions = useMemo(() => {
    if (!selectedHost) return [];
    return sessions.filter((s) => s.host_id === selectedHost.id);
  }, [selectedHost, sessions]);

  const completedHostSessions = useMemo(
    () => hostSessions.filter((s) => s.status === 'completed' || s.status === 'active'),
    [hostSessions],
  );

  const cumulativeEarnedAboveNepra = useMemo(() => {
    return completedHostSessions.reduce((acc, s) => {
      const kwh = s.delivered_kwh > 0 ? s.delivered_kwh : s.allocated_kwh;
      const rate = s.rate_pkr || selectedHost?.price_per_kwh_pkr || 24;
      return acc + Math.max(0, (rate - NEPRA_RATE) * kwh);
    }, 0);
  }, [completedHostSessions, selectedHost?.price_per_kwh_pkr]);

  const breakerChecksPassed = useMemo(() => {
    return hostSessions.filter(
      (s) =>
        !(
          s.status === 'refunded' &&
          (s.reroute_reason?.includes('earthing') || s.reroute_reason?.includes('fault'))
        ),
    ).length;
  }, [hostSessions]);

  if (!selectedHost) {
    return (
      <section className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6 text-sm text-[var(--volti-ink-muted)]">
        No solar hosts loaded yet.
      </section>
    );
  }

  const isHybrid = selectedHost.inverter_type === 'hybrid_storage';
  const pctMoreThanNepra = Math.round(
    ((draftRate - NEPRA_RATE) / NEPRA_RATE) * 100,
  );

  return (
    <div dir={language === 'ur' ? 'rtl' : 'ltr'} className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--volti-border)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-emerald)]">
            {t.wsCKicker}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            {t.wsCTitle}
          </h1>
          <p className="mt-1 text-xs text-[var(--volti-ink-muted)]">
            {t.nepraBaselineTag} ·{' '}
            <span>
              {storageMode === 'supabase'
                ? 'Supabase Postgres'
                : storageMode === 'in_memory_fallback'
                  ? 'Local demo data · not shared between visitors'
                  : 'Loading'}
            </span>
          </p>
        </div>

        <div className="w-full lg:w-96">
          <label
            htmlFor="host-portal-switcher"
            className="block text-xs font-semibold text-[var(--volti-ink-muted)]"
          >
            {t.hostSwitcherLabel}
          </label>
          <div className="relative mt-1.5">
            <select
              id="host-portal-switcher"
              value={selectedHost.id}
              onChange={(e) => setSelectedHostId(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-3.5 py-2 text-sm font-semibold text-[var(--volti-ink)] focus:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              {hosts.map((host) => (
                <option key={host.id} value={host.id}>
                  {host.host_name} ({host.zone_area}, {host.city})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <section
            aria-label={t.outletControlTitle}
            className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--volti-border)] pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[var(--volti-emerald)]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
                  {t.outletControlTitle}
                </h2>
              </div>

              <span className="font-mono-tabular text-xs font-semibold text-[var(--volti-ink-muted)]">
                {selectedHost.feeder_code} · {selectedHost.solar_surplus_kw.toFixed(1)} kW
              </span>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
                  {t.availabilityLabel}
                </p>
                <p
                  className={`mt-1 text-sm font-bold ${
                    selectedHost.is_available
                      ? 'text-[var(--volti-emerald)]'
                      : 'text-[var(--volti-crimson)]'
                  }`}
                >
                  {selectedHost.is_available ? t.availableStatus : t.offlineStatus}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={selectedHost.is_available}
                aria-label={`${t.availabilityLabel}: ${selectedHost.is_available ? t.availableStatus : t.offlineStatus}`}
                onClick={handleToggleAvailability}
                disabled={isSavingOutlet}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                  selectedHost.is_available
                    ? 'bg-[var(--volti-emerald-fill)] text-white'
                    : 'border border-[var(--volti-crimson)] bg-[var(--volti-crimson)]/15 text-[var(--volti-crimson)]'
                }`}
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                <span>
                  {selectedHost.is_available ? 'Online (Click to Pause)' : 'Paused (Click to Enable)'}
                </span>
              </button>
            </div>

            <div className="space-y-3 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="host-tariff-slider"
                  className="text-xs font-semibold text-[var(--volti-ink)]"
                >
                  {t.tariffSliderLabel}
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--volti-ink-muted)]">
                    Rs
                  </span>
                  <input
                    id="host-tariff-number"
                    type="number"
                    min={HOST_MIN_TARIFF_PKR}
                    max={HOST_MAX_TARIFF_PKR}
                    step={0.5}
                    value={draftRate}
                    aria-label={t.tariffSliderLabel}
                    onChange={(e) => handleRateChange(Number(e.target.value))}
                    onBlur={handleRateCommit}
                    className="min-h-[44px] w-24 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-3 text-right font-mono-tabular text-sm font-bold text-[var(--volti-ink)] focus:border-[var(--volti-emerald)] focus:outline-none"
                  />
                </div>
              </div>

              <input
                id="host-tariff-slider"
                type="range"
                min={HOST_MIN_TARIFF_PKR}
                max={HOST_MAX_TARIFF_PKR}
                step={0.5}
                value={draftRate}
                onChange={(e) => handleRateChange(Number(e.target.value))}
                onMouseUp={handleRateCommit}
                onTouchEnd={handleRateCommit}
                onKeyUp={handleRateCommit}
                aria-label={t.tariffSliderLabel}
                className="min-h-[44px] w-full accent-[var(--volti-emerald)] cursor-pointer"
              />

              <p className="rounded-lg border border-[var(--volti-emerald)]/35 bg-[var(--volti-emerald)]/10 px-3.5 py-2.5 text-xs font-semibold text-[var(--volti-ink)]">
                {t.nepraDeltaPrefix}{' '}
                <span className="font-mono-tabular text-sm font-extrabold text-[var(--volti-emerald)]">
                  +{pctMoreThanNepra}%
                </span>{' '}
                {t.nepraDeltaSuffix}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div
                role="status"
                aria-label={`${t.inverterClassLabel}: ${isHybrid ? t.hybridBadgeText : t.gridTiedBadgeText}`}
                className={`rounded-xl border p-4 space-y-2 ${
                  isHybrid
                    ? 'border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/10'
                    : 'border-[var(--volti-amber)] bg-[var(--volti-amber)]/10'
                }`}
              >
                <p className="text-[11px] font-semibold text-[var(--volti-ink-muted)]">
                  {t.inverterClassLabel}
                </p>
                <div
                  className={`flex items-start gap-2 text-sm font-bold ${
                    isHybrid
                      ? 'text-[var(--volti-emerald)]'
                      : 'text-[var(--volti-amber)]'
                  }`}
                >
                  {isHybrid ? (
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Zap className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isHybrid ? t.hybridBadgeText : t.gridTiedBadgeText}</span>
                </div>
              </div>

              <div
                role="status"
                aria-label={`${t.earthingCardTitle}: ${selectedHost.earthing_verified ? t.earthingVerified : t.earthingFailed}`}
                className={`rounded-xl border p-4 space-y-2 ${
                  selectedHost.earthing_verified
                    ? 'border-[var(--volti-border)] bg-[var(--volti-surface-alt)]'
                    : 'border-[var(--volti-crimson)] bg-[var(--volti-crimson)]/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[var(--volti-ink-muted)]">
                    {t.earthingCardTitle}
                  </p>
                  <span className="font-mono-tabular text-xs font-bold text-[var(--volti-ink)]">
                    {selectedHost.max_safe_amps} A
                  </span>
                </div>
                <div
                  className={`flex items-center gap-1.5 text-sm font-bold ${
                    selectedHost.earthing_verified
                      ? 'text-[var(--volti-emerald)]'
                      : 'text-[var(--volti-crimson)]'
                  }`}
                >
                  {selectedHost.earthing_verified ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {selectedHost.earthing_verified
                      ? t.earthingVerified
                      : t.earthingFailed}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--volti-ink-muted)] leading-snug">
                  {t.earthingWarningCopy}
                </p>
              </div>
            </div>

            {outletError && (
              <p role="alert" className="text-xs font-semibold text-[var(--volti-crimson)]">
                {outletError}
              </p>
            )}
          </section>

          <section
            aria-label={t.ledgerQueryTitle}
            className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <MessageSquare
                  className="h-4 w-4 text-[var(--volti-emerald)]"
                  aria-hidden="true"
                />
                <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
                  {t.ledgerQueryTitle}
                </h2>
              </div>
              <p className="text-xs text-[var(--volti-ink-muted)]">
                {t.ledgerQuerySubtitle}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRunLedgerQuery();
              }}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="text"
                value={ledgerQuestion}
                onChange={(e) => setLedgerQuestion(e.target.value)}
                placeholder={PLACEHOLDER_QUESTIONS[placeholderIndex]}
                aria-label={t.ledgerQueryTitle}
                className="min-h-[48px] flex-1 rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-bg)] px-4 text-sm text-[var(--volti-ink)] placeholder:text-[var(--volti-ink-muted)] focus:border-[var(--volti-emerald)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isQueryingLedger || !ledgerQuestion.trim()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-5 py-2.5 text-sm font-bold text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                {isQueryingLedger ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{t.ledgerAskingBtn}</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{t.ledgerAskBtn}</span>
                  </>
                )}
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {QUICK_LEDGER_PROMPTS.map((sampleQ) => {
                const isUrduScript = /[\u0600-\u06FF]/.test(sampleQ);
                return (
                  <button
                    key={sampleQ}
                    type="button"
                    dir={isUrduScript ? 'rtl' : 'ltr'}
                    disabled={isQueryingLedger}
                    onClick={() => {
                      setLedgerQuestion(sampleQ);
                      void handleRunLedgerQuery(sampleQ);
                    }}
                    className={`min-h-[44px] rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-left text-xs font-medium text-[var(--volti-ink)] transition-colors hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                      isUrduScript ? 'font-urdu text-right' : ''
                    }`}
                  >
                    “{sampleQ}”
                  </button>
                );
              })}
            </div>

            {ledgerError && (
              <p role="alert" className="text-xs font-semibold text-[var(--volti-crimson)]">
                {ledgerError}
              </p>
            )}

            {ledgerResult && (
              <div className="space-y-3 rounded-xl border border-[var(--volti-emerald)]/45 bg-[var(--volti-bg)] p-4">
                <p
                  dir={/[\u0600-\u06FF]/.test(ledgerResult.answer_text) ? 'rtl' : 'ltr'}
                  className={`text-sm font-medium leading-relaxed text-[var(--volti-ink)] ${
                    /[\u0600-\u06FF]/.test(ledgerResult.answer_text) ? 'font-urdu' : ''
                  }`}
                >
                  {ledgerResult.answer_text}
                </p>

                <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--volti-border)] pt-3 sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-[var(--volti-ink-muted)]">
                      {t.ledgerVoltiTotal}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-[var(--volti-ink)]">
                      Rs {ledgerResult.supporting_numbers.volti_earnings_pkr.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--volti-ink-muted)]">
                      {t.ledgerNepraEq}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-[var(--volti-ink-muted)]">
                      Rs {ledgerResult.supporting_numbers.nepra_equivalent_pkr.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--volti-ink-muted)]">
                      {t.ledgerNetDelta}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-[var(--volti-emerald)]">
                      +Rs {ledgerResult.supporting_numbers.delta_pkr.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--volti-ink-muted)]">
                      {t.ledgerSessionsCounted}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-[var(--volti-ink)]">
                      {ledgerResult.supporting_numbers.sessions_counted}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6 lg:col-span-6">
          <NepraArbitrageChart
            voltiRatePkr={draftRate}
            hostName={selectedHost.host_name}
          />

          <section
            aria-label={t.demandInsightsTitle}
            className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--volti-border)] pb-3">
              <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
                {t.demandInsightsTitle}
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-[var(--volti-ink-muted)]">
                {hostSessions.length} total sessions
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--volti-emerald)]/45 bg-[var(--volti-emerald)]/10 p-4">
                <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
                  {t.rsAboveNepraLabel}
                </p>
                <p className="mt-1.5 font-mono-tabular text-3xl font-extrabold text-[var(--volti-emerald)]">
                  +Rs {cumulativeEarnedAboveNepra.toFixed(2)}
                </p>
                <p className="mt-1 text-[11px] text-[var(--volti-ink-muted)]">
                  Σ (rate − Rs {NEPRA_NET_BILLING_PKR}) × delivered_kwh ({completedHostSessions.length} settled)
                </p>
              </div>

              <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
                <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
                  {t.breakerChecksPassedLabel}
                </p>
                <p className="mt-1.5 font-mono-tabular text-3xl font-extrabold text-[var(--volti-ink)]">
                  {breakerChecksPassed}
                </p>
                <p className="mt-1 text-[11px] text-[var(--volti-ink-muted)]">
                  Zero host-fault escrow refunds
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-[var(--volti-ink-muted)]">
                {t.liveReservationsTitle}
              </h3>

              {hostSessions.length === 0 ? (
                <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 text-xs text-[var(--volti-ink-muted)]">
                  {t.noHostSessionsEmpty}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--volti-border)]">
                  <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)]">
                        <th className="px-4 py-2.5 font-semibold">PIN / ID</th>
                        <th className="px-4 py-2.5 font-semibold">{t.sessionStatusCol}</th>
                        <th className="px-4 py-2.5 font-semibold text-right">
                          {t.deliveredKwhCol}
                        </th>
                        <th className="px-4 py-2.5 font-semibold text-right">
                          {t.hostPayoutCol}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--volti-border)]">
                      {hostSessions.map((sess) => {
                        const effectiveKwh =
                          sess.status === 'completed' && sess.delivered_kwh <= 0
                            ? sess.allocated_kwh
                            : sess.delivered_kwh;
                        const gross = effectiveKwh * sess.rate_pkr;
                        const hostPayout = gross * HOST_SHARE_RATE;
                        const statusColor =
                          sess.status === 'completed' || sess.status === 'active'
                            ? 'text-[var(--volti-emerald)]'
                            : sess.status === 'refunded'
                              ? 'text-[var(--volti-crimson)]'
                              : 'text-[var(--volti-amber)]';
                        return (
                          <tr key={sess.id} className="bg-[var(--volti-bg)]">
                            <td className="px-4 py-3 font-mono-tabular font-semibold text-[var(--volti-ink)]">
                              <span>#{sess.unlock_pin} · {sess.id.slice(0, 6)}</span>
                              {sess.fallback && (
                                <span className="ml-1.5 rounded border border-[var(--volti-amber)]/40 bg-[var(--volti-amber)]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--volti-amber)]">
                                  local
                                </span>
                              )}
                            </td>
                            <td className={`px-4 py-3 font-bold uppercase ${statusColor}`}>
                              {sess.status}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-tabular text-[var(--volti-ink)]">
                              {effectiveKwh.toFixed(2)} / {sess.allocated_kwh.toFixed(2)} kWh
                            </td>
                            <td className="px-4 py-3 text-right font-mono-tabular font-bold text-[var(--volti-emerald)]">
                              Rs {hostPayout.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {feeders.map((feeder) => {
          const statusColor =
            feeder.current_status === 'online'
              ? 'text-[var(--volti-emerald)]'
              : feeder.current_status === 'voltage_sag'
                ? 'text-[var(--volti-amber)]'
                : 'text-[var(--volti-crimson)]';
          const statusLabel =
            feeder.current_status === 'online'
              ? 'Online'
              : feeder.current_status === 'voltage_sag'
                ? 'Voltage Sag'
                : 'Outage Active';
          return (
            <div
              key={feeder.feeder_code}
              className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-bold text-[var(--volti-ink)]">
                  {feeder.feeder_code} · {feeder.disco_name}
                </span>
                <span className={`text-xs font-semibold ${statusColor}`}>
                  {statusLabel}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--volti-ink-muted)] truncate">
                {feeder.zone_name}
              </p>
              <p className="mt-2 font-mono-tabular text-sm font-semibold text-[var(--volti-ink)]">
                {feeder.ambient_temp_c.toFixed(1)} °C
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
