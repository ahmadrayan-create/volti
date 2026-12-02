import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
  ThermometerSun,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  CompleteSessionResult,
  FeederOutageResult,
  HostFaultResult,
  UrduBriefAudioPayload,
} from '../../lib/agents/agent3Runner';
import type {
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../lib/types';
import type { TelemetryPoint } from '../hooks/useSmartSocketSession';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface SmartSocketCardProps {
  session: EscrowSession;
  host: SolarHostWithFeeder | null;
  feeder: DiscoFeeder | null;
  thermalDerated: boolean;
  originalMaxAmps: number;
  safeMaxAmps: number;
  thermalReason: string | null;
  deliveredKwh: number;
  telemetryHistory: TelemetryPoint[];
  urduBrief: UrduBriefAudioPayload | null;
  rerouteResult: FeederOutageResult | null;
  completionResult: CompleteSessionResult | null;
  faultResult: HostFaultResult | null;
  isBusy: boolean;
  errorMessage: string | null;
  onVerifyPin: (pin: string) => void;
}

export function SmartSocketCard({
  session,
  host,
  feeder,
  thermalDerated,
  originalMaxAmps,
  safeMaxAmps,
  thermalReason,
  deliveredKwh,
  telemetryHistory,
  urduBrief,
  rerouteResult,
  completionResult,
  faultResult,
  isBusy,
  errorMessage,
  onVerifyPin,
}: SmartSocketCardProps) {
  const { t, language } = useVoltiPreferences();
  const [pinInput, setPinInput] = useState(session.unlock_pin);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioRef = useRef<string | null>(null);

  useEffect(() => {
    setPinInput(session.unlock_pin);
  }, [session.id, session.unlock_pin]);

  const speakWithWebSpeech = (brief: UrduBriefAudioPayload) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const textToSpeak =
        brief.language === 'ur'
          ? brief.urdu_text || brief.roman_urdu_text
          : brief.roman_urdu_text || brief.urdu_text;
      if (!textToSpeak.trim()) return;
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.toLowerCase().startsWith('ur')) ??
        voices.find((v) => v.lang.toLowerCase().includes('pk')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang;
      } else {
        utterance.lang = brief.language === 'ur' ? 'ur-PK' : 'en-US';
      }
      utterance.rate = 0.98;
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore speechSynthesis restrictions
    }
  };

  const playUrduBrief = (brief: UrduBriefAudioPayload) => {
    if (!brief.audio_base64) {
      speakWithWebSpeech(brief);
      return;
    }
    try {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(`data:${brief.mime_type};base64,${brief.audio_base64}`);
      audioRef.current = audio;
      audio.onerror = () => speakWithWebSpeech(brief);
      void audio.play().catch(() => {
        speakWithWebSpeech(brief);
      });
    } catch {
      speakWithWebSpeech(brief);
    }
  };

  useEffect(() => {
    if (!urduBrief) return;
    const key = urduBrief.audio_base64 ?? urduBrief.urdu_text;
    if (key && lastAudioRef.current !== key) {
      lastAudioRef.current = key;
      playUrduBrief(urduBrief);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urduBrief]);

  const latestPoint = telemetryHistory[telemetryHistory.length - 1] ?? {
    voltage: session.status === 'active' ? 231.0 : 0.0,
    amps: session.status === 'active' ? Number((safeMaxAmps * 0.92).toFixed(1)) : 0.0,
  };
  const meteredPkr = Number((deliveredKwh * session.rate_pkr).toFixed(2));
  const progressPct = Math.min(
    100,
    Math.round((deliveredKwh / Math.max(0.1, session.allocated_kwh)) * 100),
  );
  const hostSplit = Number((session.escrow_total_pkr - session.platform_fee_pkr).toFixed(2));

  const stages: { key: string; label: string; done: boolean; active: boolean }[] = [
    { key: 'reserved', label: '1. Escrow Locked', done: session.status !== 'reserved', active: session.status === 'reserved' },
    { key: 'active', label: '2. Relay Active', done: session.status === 'completed' || session.status === 'rerouted', active: session.status === 'active' },
    {
      key: 'settled',
      label:
        session.status === 'refunded'
          ? '3. Refunded Safely'
          : rerouteResult?.outcome === 'rerouted'
            ? '3. Rerouted & Live'
            : '3. Settled (85/15)',
      done: session.status === 'completed' || session.status === 'refunded',
      active: session.status === 'rerouted',
    },
  ];

  const waveformPoints =
    telemetryHistory.length > 1
      ? telemetryHistory
          .map((pt, idx) => {
            const x = (idx / Math.max(1, telemetryHistory.length - 1)) * 360;
            const y = 65 - ((pt.voltage - 205) / 35) * 45;
            return `${x.toFixed(1)},${Math.max(8, Math.min(72, y)).toFixed(1)}`;
          })
          .join(' ')
      : '0,40 360,40';

  return (
    <section
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      aria-label="Smart Socket Digital Twin"
      className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-6"
    >
      {/* Relay State Machine Progression */}
      <div className="space-y-2 border-b border-[var(--volti-border)] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
            {t.relayChainTitle}
          </p>
          <span className="font-mono-tabular text-xs font-bold uppercase text-[var(--volti-emerald)]">
            Status: {session.status} · Session {session.id.slice(0, 8)}
            {session.fallback && (
              <span className="ml-1.5 rounded border border-[var(--volti-amber)]/40 bg-[var(--volti-amber)]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--volti-amber)]">
                local
              </span>
            )}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {stages.map((st) => (
            <div
              key={st.key}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                st.active
                  ? 'border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/15 text-[var(--volti-emerald)]'
                  : st.done
                    ? 'border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink)]'
                    : 'border-[var(--volti-border)] bg-[var(--volti-bg)] text-[var(--volti-ink-muted)]'
              }`}
            >
              {st.label}
            </div>
          ))}
        </div>
      </div>

      {/* Host Summary + Thermal Derating Banner */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
            {host?.host_name ?? 'Assigned Solar Host'}
          </h2>
          <p className="text-xs text-[var(--volti-ink-muted)]">
            Feeder {host?.feeder_code ?? 'MEPCO'} ({feeder?.current_status ?? 'online'}) ·{' '}
            <span className="font-mono-tabular">
              Rs {session.rate_pkr}/kWh · Max {safeMaxAmps}A
            </span>
          </p>
        </div>

        {thermalDerated && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--volti-amber)] bg-[var(--volti-amber)]/15 px-3 py-2 font-mono-tabular text-xs font-bold text-[var(--volti-amber)]">
            <ThermometerSun className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Heat Derated: {originalMaxAmps}A → {safeMaxAmps}A
            </span>
          </div>
        )}
      </div>

      {thermalReason && (
        <p className="rounded-lg border border-[var(--volti-amber)]/40 bg-[var(--volti-amber)]/10 px-3.5 py-2 text-xs text-[var(--volti-ink)]">
          {thermalReason}
        </p>
      )}

      {/* Autonomous Reroute Oversized New Backup PIN Card */}
      {rerouteResult?.outcome === 'rerouted' && rerouteResult.new_session && (
        <div
          role="status"
          className="rounded-xl border-2 border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/15 p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <Zap className="mt-0.5 h-5 w-5 shrink-0 text-[var(--volti-emerald)]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase text-[var(--volti-emerald)]">
                Autonomous Feeder Outage Recovery Active
              </p>
              <p className="text-sm font-bold text-[var(--volti-ink)]">
                {rerouteResult.message}
              </p>
              <p className="font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                Prorated Settled: Rs {rerouteResult.prorated_delivered_pkr.toFixed(2)} · Unused Refunded: Rs{' '}
                {rerouteResult.refunded_pkr.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-surface)] p-4 text-center">
            <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
              {t.newBackupPinLabel}
            </p>
            <p className="mt-1 font-mono-tabular text-4xl font-extrabold tracking-[0.35em] text-[var(--volti-emerald)]">
              {rerouteResult.new_session.unlock_pin}
            </p>
          </div>
        </div>
      )}

      {/* PIN Entry Form when reserved */}
      {session.status === 'reserved' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onVerifyPin(pinInput);
          }}
          className="rounded-xl border border-[var(--volti-emerald)]/50 bg-[var(--volti-bg)] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[var(--volti-emerald)]" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-[var(--volti-ink)]">
                {t.enterPinTitle}
              </h3>
            </div>
            <span className="font-mono-tabular text-xs font-bold text-[var(--volti-emerald)]">
              {t.pinIssuedHint}: {session.unlock_pin}
            </span>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              aria-label={t.enterPinTitle}
              className="min-h-[48px] flex-1 rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-4 text-center font-mono-tabular text-2xl font-extrabold tracking-[0.4em] text-[var(--volti-ink)] focus:border-[var(--volti-emerald)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy || pinInput.length !== 4}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-6 py-3 text-sm font-bold text-white whitespace-nowrap disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{t.verifyPinBtn}</span>
            </button>
          </div>
        </form>
      )}

      {/* Live 4-Metric Telemetry Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.lineVoltage}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-ink)]">
            {latestPoint.voltage.toFixed(1)} V
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.chargeCurrent}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-amber)]">
            {latestPoint.amps.toFixed(2)} A
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.deliveredEnergy}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-emerald)]">
            {deliveredKwh.toFixed(2)} / {session.allocated_kwh.toFixed(2)} kWh
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.escrowMetered}</p>
          <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--volti-ink)]">
            Rs {meteredPkr.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Live AC Waveform + Progress Bar */}
      <div className="space-y-3 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--volti-ink)]">
            {t.liveTelemetryTitle}
          </span>
          <span className="font-mono-tabular font-bold text-[var(--volti-emerald)]">
            {progressPct}%
          </span>
        </div>

        <svg
          viewBox="0 0 360 80"
          className="h-20 w-full rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)]"
          aria-label="Live voltage telemetry trace"
        >
          <line x1="0" y1="40" x2="360" y2="40" stroke="currentColor" strokeOpacity="0.12" />
          <polyline
            fill="none"
            stroke="var(--volti-emerald)"
            strokeWidth="2.2"
            points={waveformPoints}
          />
        </svg>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--volti-surface-alt)]">
          <div
            className="h-full bg-[var(--volti-emerald)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* 85 / 15 Escrow Split */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.totalEscrowLocked}</p>
          <p className="mt-1 font-mono-tabular text-lg font-extrabold text-[var(--volti-ink)]">
            Rs {session.escrow_total_pkr.toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.hostPayoutSplit}</p>
          <p className="mt-1 font-mono-tabular text-lg font-extrabold text-[var(--volti-emerald)]">
            Rs {hostSplit.toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-3.5">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">{t.platformFeeSplit}</p>
          <p className="mt-1 font-mono-tabular text-lg font-extrabold text-[var(--volti-ink)]">
            Rs {session.platform_fee_pkr.toFixed(2)}
          </p>
        </div>
      </div>

      {completionResult && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/10 p-4 text-xs font-semibold text-[var(--volti-emerald)]"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            {t.chargingCompletedTitle}: Host received Rs {completionResult.host_payout_pkr.toFixed(2)} · Platform fee Rs{' '}
            {completionResult.platform_fee_pkr.toFixed(2)}.
          </span>
        </div>
      )}

      {(faultResult || session.status === 'refunded') && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--volti-crimson)] bg-[var(--volti-crimson)]/10 p-4 text-xs font-semibold text-[var(--volti-crimson)]"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            {faultResult?.message || session.reroute_reason || t.sessionRefundedTitle}
          </span>
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="text-xs font-semibold text-[var(--volti-crimson)]">
          {errorMessage}
        </p>
      )}

      {urduBrief && (
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--volti-emerald)]">
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.agent3BriefTitle}</span>
            </div>
            <button
              type="button"
              onClick={() => playUrduBrief(urduBrief)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-emerald)] px-3 py-1.5 text-xs font-bold text-[var(--volti-emerald)] whitespace-nowrap hover:bg-[var(--volti-emerald)]/10"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.replayAudioBrief}</span>
            </button>
          </div>
          <p dir="rtl" className="font-urdu text-sm font-medium text-[var(--volti-ink)]">
            {urduBrief.urdu_text}
          </p>
          <p className="text-xs text-[var(--volti-ink-muted)]">
            {urduBrief.roman_urdu_text}
          </p>
        </div>
      )}
    </section>
  );
}
