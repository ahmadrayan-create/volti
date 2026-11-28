import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Delete,
  Flame,
  KeyRound,
  ShieldAlert,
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
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';
import type { TelemetryPoint } from '../hooks/useSmartSocketSession';

interface SmartSocketCardProps {
  session: EscrowSession;
  host: SolarHostWithFeeder;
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

const RELAY_CHAIN = [
  'RELAY LOCKED',
  'EARTHING VERIFIED',
  'CHARGING ACTIVE',
  'THERMAL DERATED',
  'TRIPPED/REROUTED',
] as const;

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
  const [pinInput, setPinInput] = useState('');
  const [isPlayingUrdu, setIsPlayingUrdu] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioPlayedRef = useRef<string | null>(null);

  const playAudioBrief = (brief: UrduBriefAudioPayload) => {
    if (!brief.audio_base64) return;
    try {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(`data:${brief.mime_type};base64,${brief.audio_base64}`);
      audioRef.current = audio;
      audio.onplay = () => setIsPlayingUrdu(true);
      audio.onended = () => setIsPlayingUrdu(false);
      audio.onerror = () => setIsPlayingUrdu(false);
      void audio.play().catch(() => setIsPlayingUrdu(false));
    } catch {
      setIsPlayingUrdu(false);
    }
  };

  useEffect(() => {
    if (
      urduBrief?.audio_base64 &&
      lastAudioPlayedRef.current !== urduBrief.audio_base64
    ) {
      lastAudioPlayedRef.current = urduBrief.audio_base64;
      playAudioBrief(urduBrief);
    }
  }, [urduBrief]);

  // Reset PIN entry pad whenever session ID changes
  useEffect(() => {
    setPinInput('');
  }, [session.id]);

  const handleDigit = (digit: string) => {
    if (pinInput.length < 4) {
      setPinInput((prev) => prev + digit);
    }
  };

  // Relay progress chain logic
  const isTrippedOrRerouted =
    session.status === 'rerouted' ||
    session.status === 'refunded' ||
    rerouteResult?.outcome === 'rerouted';

  const relayStepLit = (label: (typeof RELAY_CHAIN)[number]): boolean => {
    if (label === 'RELAY LOCKED') {
      return session.status === 'reserved';
    }
    if (label === 'EARTHING VERIFIED') {
      return (
        host.earthing_verified &&
        (session.status === 'active' || session.status === 'completed')
      );
    }
    if (label === 'CHARGING ACTIVE') {
      return session.status === 'active';
    }
    if (label === 'THERMAL DERATED') {
      // Lights up ONLY if amperage was clamped before locking
      return (
        thermalDerated &&
        (session.status === 'active' ||
          session.status === 'reserved' ||
          session.status === 'completed')
      );
    }
    if (label === 'TRIPPED/REROUTED') {
      return isTrippedOrRerouted;
    }
    return false;
  };

  // 4 Live Status LEDs
  const leds = [
    {
      label: 'Solar Input',
      tone:
        host.solar_surplus_kw > 0
          ? feeder?.current_status === 'outage' && host.inverter_type === 'grid_tied'
            ? 'crimson'
            : 'emerald'
          : 'crimson',
      detail: `${host.solar_surplus_kw.toFixed(1)} kW`,
    },
    {
      label: 'Earthing Ground Check',
      tone: host.earthing_verified ? 'emerald' : 'crimson',
      detail: host.earthing_verified ? 'Verified' : 'Fault',
    },
    {
      label: 'Thermal Guard',
      tone: thermalDerated ? 'amber' : 'emerald',
      detail: thermalDerated ? `Capped ${safeMaxAmps}A` : `${safeMaxAmps}A Nominal`,
    },
    {
      label: 'Escrow Lock',
      tone:
        session.status === 'refunded'
          ? 'crimson'
          : rerouteResult?.outcome === 'rerouted' || session.status === 'rerouted'
            ? 'amber'
            : 'emerald',
      detail: session.status.toUpperCase(),
    },
  ] as const;

  // Live Escrow Metering Math (85% Host Payout + 15% Volti Platform Fee)
  const effectiveDeliveredKwh =
    session.status === 'completed' ? session.allocated_kwh : deliveredKwh;
  const accruedTotalPkr = Number(
    (effectiveDeliveredKwh * session.rate_pkr).toFixed(2),
  );
  const accruedFeePkr = Number((accruedTotalPkr * 0.15).toFixed(2));
  const accruedHostPkr = Number((accruedTotalPkr - accruedFeePkr).toFixed(2));
  const lockedHostPkr = Number(
    (session.escrow_total_pkr - session.platform_fee_pkr).toFixed(2),
  );
  const progressPct = Math.min(
    100,
    Math.round((effectiveDeliveredKwh / Math.max(0.01, session.allocated_kwh)) * 100),
  );

  // Latest telemetry numbers
  const latestPoint = telemetryHistory[telemetryHistory.length - 1];
  const liveVoltage =
    session.status === 'active'
      ? latestPoint?.voltage ?? (feeder?.current_status === 'voltage_sag' ? 212.0 : 231.0)
      : 0;
  const liveAmps =
    session.status === 'active'
      ? latestPoint?.amps ?? Number((safeMaxAmps * 0.92).toFixed(2))
      : 0;

  // SVG Dual-Line Sparkline Coordinates (width 520 x height 150)
  const svgW = 520;
  const svgH = 150;
  const padX = 12;
  const padY = 14;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padY * 2;

  const mapVoltageY = (v: number) => {
    const minV = 195;
    const maxV = 250;
    const ratio = (Math.max(minV, Math.min(maxV, v)) - minV) / (maxV - minV);
    return padY + plotH - ratio * plotH;
  };

  const maxAmpAxis = Math.max(20, originalMaxAmps + 4);
  const mapAmpsY = (a: number) => {
    const ratio = Math.max(0, Math.min(maxAmpAxis, a)) / maxAmpAxis;
    return padY + plotH - ratio * plotH;
  };

  const voltagePath = telemetryHistory
    .map((pt, i) => {
      const x =
        padX +
        (telemetryHistory.length <= 1
          ? plotW
          : (i / (telemetryHistory.length - 1)) * plotW);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${mapVoltageY(pt.voltage).toFixed(1)}`;
    })
    .join(' ');

  const ampsPath = telemetryHistory
    .map((pt, i) => {
      const x =
        padX +
        (telemetryHistory.length <= 1
          ? plotW
          : (i / (telemetryHistory.length - 1)) * plotW);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${mapAmpsY(pt.amps).toFixed(1)}`;
    })
    .join(' ');

  const cutoffThresholdY = mapAmpsY(safeMaxAmps);
  const briefDir =
    urduBrief && /[\u0600-\u06FF]/.test(urduBrief.urdu_text) ? 'rtl' : 'ltr';

  return (
    <div dir={language === 'ur' ? 'rtl' : 'ltr'} className="space-y-5">
      {/* Oversized High-Contrast Reroute PIN Card (Best Accessibility & Inclusion Moment) */}
      {rerouteResult?.outcome === 'rerouted' && rerouteResult.new_session && (
        <div
          role="status"
          className="rounded-xl border-2 border-[var(--volti-emerald)] bg-[var(--volti-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--volti-emerald)]">
                Autonomous Recovery Active · Grid Trip Survived
              </p>
              <h3 className="font-display text-xl font-extrabold text-[var(--volti-ink)] sm:text-2xl">
                Re-Booked to {host.host_name} ({host.zone_area})
              </h3>
              <p className="text-sm text-[var(--volti-ink-muted)]">
                Undelivered escrow{' '}
                <span className="font-mono-tabular font-bold text-[var(--volti-ink)]">
                  Rs {rerouteResult.refunded_pkr?.toFixed(2)}
                </span>{' '}
                refunded from tripped grid-tied session · Hybrid solar+storage active now.
              </p>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-[var(--volti-ink)] bg-[var(--volti-bg)] px-6 py-4 text-center shrink-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--volti-ink-muted)]">
                {t.newBackupPinLabel}
              </span>
              <span className="mt-1 font-mono-tabular text-5xl font-extrabold tracking-[0.2em] text-[var(--volti-emerald)]">
                {rerouteResult.new_session.unlock_pin}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Case A: Hybrid Storage Immunity Proof Banner */}
      {rerouteResult?.outcome === 'immune_hybrid' && (
        <div
          role="status"
          className="rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/10 p-4 text-sm font-semibold text-[var(--volti-emerald)]"
        >
          {rerouteResult.message}
        </div>
      )}

      {/* Main Smart Socket Digital Twin Card */}
      <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-6">
        {/* Header & Session Metadata */}
        <div className="flex flex-col gap-3 border-b border-[var(--volti-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span
                className={
                  host.inverter_type === 'hybrid_storage'
                    ? 'text-[var(--volti-emerald)]'
                    : 'text-[var(--volti-amber)]'
                }
              >
                {host.inverter_type === 'hybrid_storage'
                  ? 'Hybrid Solar+Storage'
                  : 'Grid-Tied Host'}
              </span>
              <span aria-hidden="true" className="text-[var(--volti-ink-muted)]">
                ·
              </span>
              <span className="font-mono-tabular text-[var(--volti-ink-muted)]">
                {host.feeder_code} ({feeder?.current_status ?? 'online'})
              </span>
              <span aria-hidden="true" className="text-[var(--volti-ink-muted)]">
                ·
              </span>
              <span className="font-mono-tabular text-[var(--volti-ink-muted)]">
                {feeder?.ambient_temp_c.toFixed(1) ?? '46.0'}°C
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-[var(--volti-ink)]">
              {host.host_name}
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono-tabular rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 font-semibold text-[var(--volti-ink)]">
              Session: {session.status.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Thermal Guardrail Inline Explanation (Scenario 2 Proof) */}
        {thermalReason && (
          <div
            className={`flex items-start gap-2.5 rounded-lg border p-3.5 text-xs ${
              thermalDerated
                ? 'border-[var(--volti-amber)] bg-[var(--volti-amber)]/10 text-[var(--volti-ink)]'
                : 'border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)]'
            }`}
          >
            <Flame
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                thermalDerated ? 'text-[var(--volti-amber)]' : 'text-[var(--volti-emerald)]'
              }`}
              aria-hidden="true"
            />
            <p className="leading-relaxed">{thermalReason}</p>
          </div>
        )}

        {/* Physical Relay State Indicator Chain */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
            {t.relayChainTitle}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {RELAY_CHAIN.map((label) => {
              const lit = relayStepLit(label);
              const isDangerLabel = label === 'TRIPPED/REROUTED';
              const isThermalLabel = label === 'THERMAL DERATED';

              let activeClass =
                'border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/15 text-[var(--volti-emerald)]';
              if (isDangerLabel && lit) {
                activeClass =
                  'border-[var(--volti-crimson)] bg-[var(--volti-crimson)]/15 text-[var(--volti-crimson)]';
              } else if (isThermalLabel && lit) {
                activeClass =
                  'border-[var(--volti-amber)] bg-[var(--volti-amber)]/15 text-[var(--volti-amber)]';
              }

              return (
                <div
                  key={label}
                  className={`flex min-h-[44px] items-center justify-center rounded-lg border px-2 py-2 text-center font-mono-tabular text-[11px] font-bold transition-colors ${
                    lit
                      ? activeClass
                      : 'border-[var(--volti-border)] bg-[var(--volti-bg)] text-[var(--volti-ink-muted)] opacity-55'
                  }`}
                >
                  {label}
                </div>
              );
            })}
          </div>
        </div>

        {/* 4 Live Status LEDs (Icon + Text + Color) */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {leds.map((led) => {
            const dotBg =
              led.tone === 'emerald'
                ? 'bg-emerald-500'
                : led.tone === 'amber'
                  ? 'bg-amber-500'
                  : 'bg-red-500';
            return (
              <div
                key={led.label}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {led.tone === 'emerald' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                  ) : led.tone === 'amber' ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
                  )}
                  <span
                    aria-hidden="true"
                    className={`sr-only h-2.5 w-2.5 shrink-0 rounded-full ${dotBg}`}
                  />
                  <span className="truncate text-xs font-semibold text-[var(--volti-ink)]">
                    {led.label}
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] text-[var(--volti-ink-muted)] shrink-0">
                  {led.detail}
                </span>
              </div>
            );
          })}
        </div>

        {/* 4-Digit Smart Socket PIN Keypad when status === 'reserved' */}
        {session.status === 'reserved' && (
          <div className="grid grid-cols-1 gap-6 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-5 md:grid-cols-12">
            <div className="flex flex-col justify-between space-y-4 md:col-span-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--volti-emerald)]">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>{t.enterPinTitle}</span>
                </div>
                <p className="mt-1 text-xs text-[var(--volti-ink-muted)]">
                  {t.pinIssuedHint}{' '}
                  <button
                    type="button"
                    onClick={() => setPinInput(session.unlock_pin)}
                    aria-label={`Auto-fill PIN ${session.unlock_pin}`}
                    className="inline-flex min-h-[44px] items-center font-mono-tabular font-bold text-[var(--volti-ink)] underline decoration-[var(--volti-emerald)] underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-emerald)] focus-visible:ring-offset-2"
                  >
                    {session.unlock_pin}
                  </button>
                </p>
              </div>

              {/* 4-Digit Visual Display */}
              <div dir="ltr" className="grid grid-cols-4 gap-2">
                {[0, 1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="flex h-16 items-center justify-center rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] font-mono-tabular text-2xl font-extrabold text-[var(--volti-ink)]"
                  >
                    {pinInput[slot] ?? '·'}
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={isBusy || pinInput.length !== 4}
                onClick={() => onVerifyPin(pinInput)}
                aria-label={t.verifyPinBtn}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald)] px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-emerald)] focus-visible:ring-offset-2"
              >
                <Zap className="h-4 w-4" aria-hidden="true" />
                <span>{t.verifyPinBtn}</span>
              </button>
            </div>

            {/* Large Touch Keypad */}
            <div dir="ltr" className="grid grid-cols-3 gap-2 md:col-span-7">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Del'].map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={isBusy}
                    aria-label={
                      key === 'Clear'
                        ? 'Clear PIN'
                        : key === 'Del'
                          ? 'Delete last digit'
                          : `Digit ${key}`
                    }
                    onClick={() => {
                      if (key === 'Clear') setPinInput('');
                      else if (key === 'Del') setPinInput((p) => p.slice(0, -1));
                      else handleDigit(key);
                    }}
                    className="flex min-h-[48px] items-center justify-center rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)] font-mono-tabular text-base font-bold text-[var(--volti-ink)] transition-colors hover:border-[var(--volti-emerald)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-emerald)] focus-visible:ring-offset-2"
                  >
                    {key === 'Del' ? (
                      <Delete className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      key
                    )}
                  </button>
                ),
              )}
            </div>
          </div>
        )}

        {/* Live Telemetry Readouts + Dual-Line SVG Sparkline */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-3.5">
              <p className="text-xs text-[var(--volti-ink-muted)]">{t.lineVoltage}</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--volti-emerald)]">
                {liveVoltage.toFixed(1)} V
              </p>
            </div>
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-3.5">
              <p className="text-xs text-[var(--volti-ink-muted)]">
                {t.chargeCurrent} (Cap {safeMaxAmps}A)
              </p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--volti-amber)]">
                {liveAmps.toFixed(2)} A
              </p>
            </div>
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-3.5">
              <p className="text-xs text-[var(--volti-ink-muted)]">{t.deliveredEnergy}</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--volti-ink)]">
                {effectiveDeliveredKwh.toFixed(2)} kWh
              </p>
            </div>
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-3.5">
              <p className="text-xs text-[var(--volti-ink-muted)]">{t.escrowMetered}</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--volti-ink)]">
                Rs {accruedTotalPkr.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Dual-Line SVG Sparkline with Crimson Thermal Derating Cutoff Threshold */}
          <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--volti-ink)]">
                {t.liveTelemetryTitle}
              </span>
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                <span className="font-semibold text-emerald-500">— Voltage (V)</span>
                <span className="font-semibold text-amber-500">— Current (A)</span>
                <span className="font-semibold text-red-500">
                  - - Thermal Derating Cutoff ({safeMaxAmps}A / 45°C Equiv.)
                </span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="h-36 w-full overflow-visible"
              role="img"
              aria-label="Live voltage and current sparkline with crimson thermal cutoff line"
            >
              {/* Subtle horizontal grid guides */}
              <line
                x1={padX}
                y1={padY}
                x2={svgW - padX}
                y2={padY}
                stroke="currentColor"
                strokeOpacity="0.1"
              />
              <line
                x1={padX}
                y1={svgH / 2}
                x2={svgW - padX}
                y2={svgH / 2}
                stroke="currentColor"
                strokeOpacity="0.1"
              />
              <line
                x1={padX}
                y1={svgH - padY}
                x2={svgW - padX}
                y2={svgH - padY}
                stroke="currentColor"
                strokeOpacity="0.1"
              />

              {/* Visible Crimson Thermal Derating Cutoff Threshold Line */}
              <line
                x1={padX}
                y1={cutoffThresholdY}
                x2={svgW - padX}
                y2={cutoffThresholdY}
                stroke="#ef4444"
                strokeWidth="1.75"
                strokeDasharray="6 4"
              />
              <text
                x={svgW - padX}
                y={Math.max(12, cutoffThresholdY - 5)}
                textAnchor="end"
                fill="#ef4444"
                fontSize="10"
                fontWeight="700"
              >
                THERMAL CAP {safeMaxAmps}A (45°C)
              </text>

              {telemetryHistory.length > 1 ? (
                <>
                  <path
                    d={voltagePath}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={ampsPath}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              ) : (
                <text
                  x={svgW / 2}
                  y={svgH / 2 + 4}
                  textAnchor="middle"
                  fill="currentColor"
                  fillOpacity="0.45"
                  fontSize="12"
                >
                  {session.status === 'active'
                    ? 'Initializing telemetry samples…'
                    : 'Enter 4-digit PIN above to start live Voltage/Current telemetry'}
                </text>
              )}
            </svg>
          </div>
        </div>

        {/* Progressive kWh Energy Bar + Live Split-Escrow Counter */}
        <div className="space-y-4 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--volti-ink)]">
                {t.deliveryProgress} ({progressPct}%)
              </span>
              <span className="font-mono-tabular font-bold text-[var(--volti-ink)]">
                {effectiveDeliveredKwh.toFixed(2)} / {session.allocated_kwh.toFixed(2)} kWh
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--volti-bg)]">
              <div
                className="h-full bg-[var(--volti-emerald)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--volti-border)] pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="font-semibold text-[var(--volti-ink)]">
                {t.totalEscrowLocked}:{' '}
              </span>
              <span className="font-mono-tabular font-bold text-[var(--volti-ink)]">
                Rs {session.escrow_total_pkr.toFixed(2)}
              </span>
            </div>
            <div className="font-mono-tabular text-[var(--volti-ink-muted)]">
              <span className="font-semibold text-[var(--volti-emerald)]">
                {t.hostPayoutSplit}: Rs {accruedHostPkr.toFixed(2)}
              </span>{' '}
              (locked Rs {lockedHostPkr.toFixed(2)}) +{' '}
              <span className="font-semibold text-[var(--volti-ink)]">
                {t.platformFeeSplit}: Rs {accruedFeePkr.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Completed Settlement Banner */}
        {session.status === 'completed' && completionResult && (
          <div className="flex items-start gap-3 rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/10 p-4 text-sm">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--volti-emerald)]"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold text-[var(--volti-ink)]">
                {t.chargingCompletedTitle}
              </p>
              <p className="mt-1 font-mono-tabular text-xs text-[var(--volti-ink-muted)]">
                Delivered {session.allocated_kwh.toFixed(2)} kWh · {t.hostPayoutSplit}: Rs{' '}
                {completionResult.host_payout_pkr.toFixed(2)} · {t.platformFeeSplit}: Rs{' '}
                {completionResult.platform_fee_pkr.toFixed(2)} · Total: Rs{' '}
                {session.escrow_total_pkr.toFixed(2)}
              </p>
            </div>
          </div>
        )}

        {/* Refunded State Banner */}
        {session.status === 'refunded' && (
          <div className="flex items-start gap-3 rounded-xl border border-[var(--volti-crimson)] bg-[var(--volti-crimson)]/10 p-4 text-sm">
            <ShieldAlert
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--volti-crimson)]"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold text-[var(--volti-crimson)]">
                {t.sessionRefundedTitle}
              </p>
              <p className="mt-1 text-xs text-[var(--volti-ink)]">
                {faultResult?.message ??
                  rerouteResult?.message ??
                  errorMessage ??
                  'Escrow refunded to rider wallet.'}
              </p>
            </div>
          </div>
        )}

        {/* Bilingual Voice Audio Brief Display + On-Screen Transcript + Replay */}
        {urduBrief && (
          <div className="space-y-3 rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[var(--volti-ink-muted)]">
                {t.agent3BriefTitle}
              </p>
              {urduBrief.audio_base64 && (
                <button
                  type="button"
                  onClick={() => playAudioBrief(urduBrief)}
                  aria-label={t.replayAudioBrief}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-4 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-emerald)] focus-visible:ring-offset-2"
                >
                  <Volume2 className="h-4 w-4 text-[var(--volti-emerald)]" aria-hidden="true" />
                  <span>{isPlayingUrdu ? t.playingAudioBrief : t.replayAudioBrief}</span>
                </button>
              )}
            </div>
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)] p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--volti-ink-muted)]">
                {t.audioTranscriptLabel}
              </p>
              <p dir={briefDir} className="mt-1 text-sm font-medium leading-relaxed text-[var(--volti-ink)]">
                {urduBrief.urdu_text}
              </p>
            </div>
          </div>
        )}

        {errorMessage && session.status !== 'refunded' && (
          <p role="alert" className="text-xs font-semibold text-[var(--volti-crimson)]">
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
