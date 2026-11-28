import { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  Lock,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  FileText,
} from 'lucide-react';
import type {
  ArbitrageRouteResult,
  UrduBriefResult,
} from '../../lib/agents/orchestratorRunner';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../lib/types';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';
import { MicroGridRadar } from './MicroGridRadar';

interface HostRecommendationCardProps {
  arbitrageResult: ArbitrageRouteResult;
  urduBrief: UrduBriefResult | null;
  briefError: string | null;
  kwhNeeded: number;
  isLockingEscrow: boolean;
  onConfirmAndLockEscrow: (hostId: string) => void;
  hosts: SolarHostWithFeeder[];
  feeders: DiscoFeeder[];
  sessions: EscrowSession[];
  logs: AgentExecutionLog[];
  riderZone?: string | null;
  riderRangeKm?: number | null;
}

export function HostRecommendationCard({
  arbitrageResult,
  urduBrief,
  briefError,
  kwhNeeded,
  isLockingEscrow,
  onConfirmAndLockEscrow,
  hosts,
  feeders,
  sessions,
  logs,
  riderZone,
  riderRangeKm,
}: HostRecommendationCardProps) {
  const { t, language } = useVoltiPreferences();
  const [showAlternatives, setShowAlternatives] = useState(true);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [chosenHostId, setChosenHostId] = useState<string>(
    arbitrageResult.selected_host_id,
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastPlayedRef = useRef<string | null>(null);

  useEffect(() => {
    setChosenHostId(arbitrageResult.selected_host_id);
  }, [arbitrageResult.selected_host_id]);

  const winner =
    arbitrageResult.ranked_hosts.find((h) => h.host_id === chosenHostId) ??
    arbitrageResult.ranked_hosts.find(
      (h) => h.host_id === arbitrageResult.selected_host_id,
    ) ??
    arbitrageResult.ranked_hosts[0];

  const runnerUps = arbitrageResult.ranked_hosts.filter(
    (h) => h.host_id !== winner?.host_id,
  );

  const playUrduBriefAudio = (base64: string, mimeType: string) => {
    try {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(`data:${mimeType};base64,${base64}`);
      audioRef.current = audio;
      audio.onplay = () => setIsPlayingAudio(true);
      audio.onended = () => setIsPlayingAudio(false);
      audio.onerror = () => setIsPlayingAudio(false);
      void audio.play().catch(() => {
        setIsPlayingAudio(false);
      });
    } catch {
      setIsPlayingAudio(false);
    }
  };

  useEffect(() => {
    if (
      urduBrief?.audio_base64 &&
      lastPlayedRef.current !== urduBrief.audio_base64
    ) {
      lastPlayedRef.current = urduBrief.audio_base64;
      playUrduBriefAudio(urduBrief.audio_base64, urduBrief.mime_type);
    }
  }, [urduBrief]);

  if (!winner) return null;

  const isHybrid = winner.inverter_type === 'hybrid_storage';
  const estimatedCostPkr = Number(
    (winner.price_per_kwh_pkr * kwhNeeded).toFixed(0),
  );
  const briefDir =
    (urduBrief?.language ?? language) === 'ur' ? 'rtl' : 'ltr';

  return (
    <section
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      aria-label={t.agentSelectedHost}
      className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-5"
    >
      {/* Winner Header */}
      <div className="flex flex-col gap-4 border-b border-[var(--volti-border)] pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="text-[var(--volti-emerald)]">
              {winner.host_id === arbitrageResult.selected_host_id
                ? t.agentSelectedHost
                : t.selectedAltHost}
            </span>
            <span aria-hidden="true" className="text-[var(--volti-ink-muted)]">
              ·
            </span>
            <span
              role="status"
              aria-label={isHybrid ? t.hybridSafe : t.gridTiedRisk}
              className={`inline-flex items-center gap-1 ${
                isHybrid
                  ? 'text-[var(--volti-emerald)]'
                  : 'text-[var(--volti-amber)]'
              }`}
            >
              {isHybrid ? (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isHybrid ? t.hybridSafe : t.gridTiedRisk}</span>
            </span>
            <span aria-hidden="true" className="text-[var(--volti-ink-muted)]">
              ·
            </span>
            <span className="font-mono-tabular text-[var(--volti-ink-muted)]">
              {winner.feeder_code}
            </span>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)]">
            {winner.host_name}
          </h2>

          {/* Exact 1-sentence reason directly from Agent 2 */}
          <p className="text-sm font-medium text-[var(--volti-ink)] leading-relaxed">
            {winner.reason}
          </p>
        </div>

        {/* Key Economics & Thermal Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:shrink-0">
          <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2.5">
            <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.solarRate}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-[var(--volti-ink)]">
              Rs {winner.price_per_kwh_pkr}/kWh
            </p>
          </div>
          <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2.5">
            <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.riderSavings}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-[var(--volti-emerald)]">
              {winner.rider_savings_pct}%
            </p>
          </div>
          <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2.5">
            <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.detour}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-[var(--volti-ink)]">
              {winner.detour_km.toFixed(1)} km
            </p>
          </div>
          <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2.5">
            <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.estCharge}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-[var(--volti-ink)]">
              Rs {estimatedCostPkr}
            </p>
          </div>
        </div>
      </div>

      {/* Bilingual Audio Dispatch Brief + Persistent On-Screen Transcript + Shared Micro-Grid Radar Inset */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 lg:col-span-7 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
              {t.audioBriefTitle}
            </p>

            {urduBrief?.audio_base64 && (
              <button
                type="button"
                onClick={() =>
                  playUrduBriefAudio(urduBrief.audio_base64!, urduBrief.mime_type)
                }
                aria-label={t.replayAudioBrief}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-4 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap shrink-0 hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
              >
                <Volume2 className="h-4 w-4 text-[var(--volti-emerald)]" aria-hidden="true" />
                <span>{isPlayingAudio ? t.playingAudioBrief : t.replayAudioBrief}</span>
              </button>
            )}
          </div>

          {/* Readable On-Screen Transcript beneath audio control */}
          <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--volti-emerald)]">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.audioTranscriptLabel}</span>
            </div>
            {urduBrief ? (
              <p
                dir={briefDir}
                className="text-sm font-medium text-[var(--volti-ink)] leading-relaxed"
              >
                {urduBrief.urdu_text}
              </p>
            ) : briefError ? (
              <p className="text-xs text-[var(--volti-amber)]">{briefError}</p>
            ) : (
              <p className="text-xs text-[var(--volti-ink-muted)]">
                {t.synthesizingBrief}
              </p>
            )}
          </div>
        </div>

        {/* Persistent Shared Multan Micro-Grid Radar Inset */}
        <div className="lg:col-span-5">
          <MicroGridRadar
            compact
            hosts={hosts}
            feeders={feeders}
            sessions={sessions}
            logs={logs}
            riderZone={riderZone}
            riderRangeKm={riderRangeKm}
            selectedHostId={winner.host_id}
          />
        </div>
      </div>

      {/* 2 Runner-Ups Compact Trade-Off Comparison Row */}
      {runnerUps.length > 0 && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowAlternatives((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            <span>
              {showAlternatives
                ? `${t.hideAlternatives} (${runnerUps.length})`
                : `${t.compareAlternatives} (${runnerUps.length})`}
            </span>
            {showAlternatives ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showAlternatives && (
            <div className="overflow-x-auto rounded-xl border border-[var(--volti-border)]">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)]">
                    <th className="px-4 py-2.5 font-semibold">{t.altHostCol}</th>
                    <th className="px-4 py-2.5 font-semibold">{t.backupTypeCol}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.rateCol}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.riderSavings}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.detour}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.selectCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--volti-border)]">
                  {runnerUps.map((alt) => {
                    const altHybrid = alt.inverter_type === 'hybrid_storage';
                    return (
                      <tr key={alt.host_id} className="bg-[var(--volti-bg)]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[var(--volti-ink)]">
                            {alt.host_name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--volti-ink-muted)]">
                            {alt.reason}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              altHybrid
                                ? 'text-[var(--volti-emerald)]'
                                : 'text-[var(--volti-amber)]'
                            }`}
                          >
                            {altHybrid ? 'Hybrid · Safe' : 'Grid-Tied · Risk'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[var(--volti-ink)]">
                          Rs {alt.price_per_kwh_pkr}/kWh
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[var(--volti-emerald)]">
                          {alt.rider_savings_pct}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-[var(--volti-ink)]">
                          {alt.detour_km.toFixed(1)} km
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setChosenHostId(alt.host_id)}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-4 py-2 text-xs font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
                          >
                            {t.switchHostBtn}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Wired Confirm & Lock Escrow CTA -> Agent 3 -> Workspace B */}
      <div className="flex flex-col items-start justify-between gap-3 border-t border-[var(--volti-border)] pt-4 sm:flex-row sm:items-center">
        <p className="text-xs text-[var(--volti-ink-muted)]">
          {t.selectedHostSummary}:{' '}
          <span className="font-semibold text-[var(--volti-ink)]">
            {winner.host_name}
          </span>{' '}
          · 85%/15% Escrow & PIN
        </p>

        <button
          type="button"
          disabled={isLockingEscrow}
          onClick={() => onConfirmAndLockEscrow(winner.host_id)}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald)] px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
        >
          {isLockingEscrow ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{t.lockingEscrow}</span>
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{t.confirmLockEscrow}</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
