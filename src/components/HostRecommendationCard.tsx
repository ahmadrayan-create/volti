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
  autoPlayAudioSignal?: number;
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
  autoPlayAudioSignal = 0,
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

  const speakWithWebSpeech = (
    urduText: string,
    romanText: string,
    briefLang: 'en' | 'ur' | 'roman',
  ) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsPlayingAudio(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const textToSpeak =
        briefLang === 'ur' ? urduText || romanText : romanText || urduText;
      if (!textToSpeak.trim()) {
        setIsPlayingAudio(false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('ur')) ??
        voices.find((v) => v.lang.toLowerCase().includes('pk')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (preferredVoice) {
        utterance.voice = preferredVoice;
        utterance.lang = preferredVoice.lang;
      } else {
        utterance.lang = briefLang === 'ur' ? 'ur-PK' : 'en-US';
      }
      utterance.rate = 0.98;
      utterance.onstart = () => setIsPlayingAudio(true);
      utterance.onend = () => setIsPlayingAudio(false);
      utterance.onerror = () => setIsPlayingAudio(false);
      setIsPlayingAudio(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsPlayingAudio(false);
    }
  };

  const playUrduBriefAudio = (brief: UrduBriefResult) => {
    if (!brief.audio_base64) {
      speakWithWebSpeech(brief.urdu_text, brief.roman_urdu_text, brief.language);
      return;
    }
    try {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(`data:${brief.mime_type};base64,${brief.audio_base64}`);
      audioRef.current = audio;
      audio.onplay = () => setIsPlayingAudio(true);
      audio.onended = () => setIsPlayingAudio(false);
      audio.onerror = () => {
        speakWithWebSpeech(brief.urdu_text, brief.roman_urdu_text, brief.language);
      };
      void audio.play().catch(() => {
        speakWithWebSpeech(brief.urdu_text, brief.roman_urdu_text, brief.language);
      });
    } catch {
      speakWithWebSpeech(brief.urdu_text, brief.roman_urdu_text, brief.language);
    }
  };

  useEffect(() => {
    if (!urduBrief) return;
    const key = urduBrief.audio_base64 ?? urduBrief.urdu_text;
    if (key && lastPlayedRef.current !== key) {
      lastPlayedRef.current = key;
      playUrduBriefAudio(urduBrief);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urduBrief]);

  useEffect(() => {
    if (!urduBrief || autoPlayAudioSignal <= 0) return;
    playUrduBriefAudio(urduBrief);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlayAudioSignal]);

  if (!winner) {
    return (
      <section
        role="status"
        className="rounded-xl border border-[var(--volti-amber)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-2"
      >
        <p className="text-xs font-bold text-[var(--volti-amber)]">
          No outage-free host found nearby — widening search radius
        </p>
        <p className="text-sm text-[var(--volti-ink-muted)]">
          All nearby feeders reported an active outage or unavailable socket. Run dispatch again or adjust your zone to widen to adjacent Multan/city feeders.
        </p>
      </section>
    );
  }

  const isHybrid = winner.inverter_type === 'hybrid_storage';
  const estimatedCostPkr = Number((winner.price_per_kwh_pkr * kwhNeeded).toFixed(0));
  const briefDir = (urduBrief?.language ?? language) === 'ur' ? 'rtl' : 'ltr';

  return (
    <section
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      aria-label={t.agentSelectedHost}
      className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-5"
    >
      {arbitrageResult.widened_search_radius && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-[var(--volti-amber)] bg-[var(--volti-amber)]/10 px-3.5 py-2.5 text-xs font-semibold text-[var(--volti-ink)]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--volti-amber)]" aria-hidden="true" />
          <span>
            {arbitrageResult.search_notice ??
              'No outage-free host found nearby — widening search radius'}
          </span>
        </div>
      )}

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
          </div>

          <h2 className="font-display text-xl font-bold text-[var(--volti-ink)] sm:text-2xl">
            {winner.host_name}
          </h2>
          <p className="text-xs text-[var(--volti-ink-muted)]">
            {winner.zone_area}, {winner.city} · Feeder{' '}
            <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
              {winner.feeder_code}
            </span>{' '}
            ({winner.feeder_status}) ·{' '}
            <span className="font-mono-tabular">
              {winner.solar_surplus_kw.toFixed(1)} kW
            </span>{' '}
            surplus
          </p>
        </div>

        <button
          type="button"
          disabled={isLockingEscrow}
          onClick={() => onConfirmAndLockEscrow(winner.host_id)}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-5 py-3 text-sm font-bold text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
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

      {/* Arbitrage Financial Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.solarRate}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-emerald)]">
            Rs {winner.price_per_kwh_pkr}/kWh
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.riderSavings}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-ink)]">
            Rs {winner.rider_savings_pkr.toFixed(0)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.detour}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-ink)]">
            {winner.detour_km.toFixed(1)} km
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.estCharge}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-ink)]">
            Rs {estimatedCostPkr}
          </p>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-[var(--volti-ink-muted)]">
        {arbitrageResult.agent_reasoning}
      </p>

      {/* Bilingual Urdu Voice Brief + Audio Player */}
      <div className="rounded-xl border border-[var(--volti-emerald)]/35 bg-[var(--volti-bg)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--volti-emerald)]">
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            <span>{t.audioBriefTitle}</span>
          </div>

          {urduBrief && (
            <button
              type="button"
              onClick={() => playUrduBriefAudio(urduBrief)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-emerald)] px-3 py-1.5 text-xs font-bold text-[var(--volti-emerald)] whitespace-nowrap hover:bg-[var(--volti-emerald)]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPlayingAudio ? t.playingAudioBrief : t.replayAudioBrief}</span>
            </button>
          )}
        </div>

        {urduBrief ? (
          <div dir={briefDir} className="space-y-1.5 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--volti-ink-muted)]">
              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.audioTranscriptLabel}</span>
            </p>
            <p className="font-urdu text-sm font-medium leading-relaxed text-[var(--volti-ink)]">
              {urduBrief.urdu_text}
            </p>
            <p className="text-xs text-[var(--volti-ink-muted)]">
              {urduBrief.roman_urdu_text}
            </p>
          </div>
        ) : (
          <p className="text-xs text-[var(--volti-ink-muted)]">
            {briefError || t.synthesizingBrief}
          </p>
        )}
      </div>

      {/* Inline Spatial Micro-Grid Radar */}
      <MicroGridRadar
        hosts={hosts}
        feeders={feeders}
        sessions={sessions}
        logs={logs}
        riderZone={riderZone}
        riderRangeKm={riderRangeKm}
        selectedHostId={winner.host_id}
      />

      {/* Expandable Alternatives Table */}
      {(runnerUps.length > 0 || arbitrageResult.excluded_hosts.length > 0) && (
        <div className="space-y-3 border-t border-[var(--volti-border)] pt-4">
          <button
            type="button"
            onClick={() => setShowAlternatives((p) => !p)}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--volti-ink)] hover:text-[var(--volti-emerald)]"
          >
            {showAlternatives ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {showAlternatives ? t.hideAlternatives : t.compareAlternatives} (
              <span className="font-mono-tabular">{runnerUps.length}</span> eligible ·{' '}
              <span className="font-mono-tabular">{arbitrageResult.excluded_hosts.length}</span>{' '}
              excluded)
            </span>
          </button>

          {showAlternatives && (
            <div className="overflow-x-auto rounded-xl border border-[var(--volti-border)]">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)]">
                    <th className="px-4 py-2.5 font-semibold">{t.altHostCol}</th>
                    <th className="px-4 py-2.5 font-semibold">{t.backupTypeCol}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.rateCol}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Score</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.selectCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--volti-border)]">
                  {runnerUps.map((h) => (
                    <tr key={h.host_id} className="bg-[var(--volti-bg)]">
                      <td className="px-4 py-3 font-medium text-[var(--volti-ink)]">
                        {h.host_name} ({h.feeder_code})
                      </td>
                      <td className="px-4 py-3 text-[var(--volti-ink-muted)]">
                        {h.inverter_type === 'hybrid_storage' ? 'Hybrid Storage' : 'Grid-Tied'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold">
                        Rs {h.price_per_kwh_pkr}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-bold text-[var(--volti-emerald)]">
                        {h.net_arbitrage_score}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setChosenHostId(h.host_id)}
                          className="min-h-[44px] rounded-lg border border-[var(--volti-border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-emerald)]"
                        >
                          {t.switchHostBtn}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {arbitrageResult.excluded_hosts.map((h) => (
                    <tr
                      key={`ex-${h.host_id}`}
                      className="bg-[var(--volti-surface-alt)]/60 opacity-80"
                    >
                      <td className="px-4 py-3 text-[var(--volti-ink)]">
                        {h.host_name} ({h.feeder_code})
                      </td>
                      <td colSpan={3} className="px-4 py-3 text-[var(--volti-crimson)]">
                        Excluded: {h.exclusion_reason}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--volti-ink-muted)]">
                        Blocked
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
