import { RotateCcw, Zap, ShieldCheck } from 'lucide-react';
import { useVoltiPreferences } from '../../contexts/VoltiPreferencesContext';
import type { useSmartSocketSession } from '../../hooks/useSmartSocketSession';
import { ChaosSimulatorButton } from '../ChaosSimulatorButton';
import { SmartSocketCard } from '../SmartSocketCard';

interface SmartSocketWorkspaceProps {
  socket: ReturnType<typeof useSmartSocketSession>;
  onLaunchDemoSession: (mode: 'grid_tied' | 'hybrid_storage') => void;
}

export function SmartSocketWorkspace({
  socket,
  onLaunchDemoSession,
}: SmartSocketWorkspaceProps) {
  const { t, language } = useVoltiPreferences();

  return (
    <div dir={language === 'ur' ? 'rtl' : 'ltr'} className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-amber)]">
            {t.wsBKicker}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            {t.wsBTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-[var(--volti-ink-muted)]">
            {t.escrowSplitTag}
          </span>
          {socket.session && (
            <button
              type="button"
              onClick={socket.resetSession}
              aria-label={t.newSessionBtn}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-emerald)] focus-visible:ring-offset-2"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.newSessionBtn}</span>
            </button>
          )}
        </div>
      </div>

      {!socket.session || !socket.host ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6 space-y-4 lg:col-span-8">
            <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
              {t.noSessionTitle}
            </h2>
            <p className="text-sm text-[var(--volti-ink-muted)] leading-relaxed">
              {t.noSessionDesc}
            </p>

            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={socket.isBusy}
                onClick={() => onLaunchDemoSession('grid_tied')}
                className="flex min-h-[60px] flex-col items-start justify-center rounded-xl border border-[var(--volti-amber)] bg-[var(--volti-surface-alt)] px-4 py-3 text-start transition-colors hover:border-[var(--volti-ink)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-amber)] focus-visible:ring-offset-2"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--volti-amber)]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.scenario3GridBtn}</span>
                </span>
                <span className="mt-1 text-xs text-[var(--volti-ink-muted)]">
                  {t.scenario3GridSub}
                </span>
              </button>

              <button
                type="button"
                disabled={socket.isBusy}
                onClick={() => onLaunchDemoSession('hybrid_storage')}
                className="flex min-h-[60px] flex-col items-start justify-center rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-surface-alt)] px-4 py-3 text-start transition-colors hover:border-[var(--volti-ink)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-emerald)] focus-visible:ring-offset-2"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--volti-emerald)]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.scenario3HybridBtn}</span>
                </span>
                <span className="mt-1 text-xs text-[var(--volti-ink-muted)]">
                  {t.scenario3HybridSub}
                </span>
              </button>
            </div>

            {socket.errorMessage && (
              <p role="alert" className="text-xs font-semibold text-[var(--volti-crimson)]">
                {socket.errorMessage}
              </p>
            )}
          </div>

          <div className="lg:col-span-4">
            <ChaosSimulatorButton
              session={null}
              host={null}
              isBusy={socket.isBusy}
              onSimulateFeederOutage={socket.simulateFeederOutage}
              onSimulateHostFault={socket.simulateHostFault}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <SmartSocketCard
              session={socket.session}
              host={socket.host}
              feeder={socket.feeder}
              thermalDerated={socket.thermalDerated}
              originalMaxAmps={socket.originalMaxAmps}
              safeMaxAmps={socket.safeMaxAmps}
              thermalReason={socket.thermalReason}
              deliveredKwh={socket.deliveredKwh}
              telemetryHistory={socket.telemetryHistory}
              urduBrief={socket.urduBrief}
              rerouteResult={socket.rerouteResult}
              completionResult={socket.completionResult}
              faultResult={socket.faultResult}
              isBusy={socket.isBusy}
              errorMessage={socket.errorMessage}
              onVerifyPin={socket.verifyPinAndActivate}
            />
          </div>

          <div className="lg:col-span-4">
            <ChaosSimulatorButton
              session={socket.session}
              host={socket.host}
              isBusy={socket.isBusy}
              onSimulateFeederOutage={socket.simulateFeederOutage}
              onSimulateHostFault={socket.simulateHostFault}
            />
          </div>
        </div>
      )}
    </div>
  );
}
