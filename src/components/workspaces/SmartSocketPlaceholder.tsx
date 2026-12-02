import { RotateCcw, ShieldCheck, ZapOff } from 'lucide-react';
import { useVoltiPreferences } from '../../contexts/VoltiPreferencesContext';
import { useSmartSocketSession } from '../../hooks/useSmartSocketSession';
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
  const canTriggerChaos = socket.session?.status === 'active';

  return (
    <div dir={language === 'ur' ? 'rtl' : 'ltr'} className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-emerald)]">
            {t.wsBKicker}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            {t.wsBTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-[var(--volti-ink-muted)]">
            {t.escrowSplitTag}
          </span>
          {socket.session && (
            <button
              type="button"
              onClick={socket.resetSession}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap hover:border-[var(--volti-emerald)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.newSessionBtn}</span>
            </button>
          )}
        </div>
      </div>

      {!socket.session ? (
        <section className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-[var(--volti-ink)]">
              {t.noSessionTitle}
            </h2>
            <p className="max-w-2xl text-sm text-[var(--volti-ink-muted)]">
              {t.noSessionDesc}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <button
              type="button"
              onClick={() => onLaunchDemoSession('grid_tied')}
              className="flex min-h-[64px] flex-col items-start justify-center gap-1 rounded-xl border border-[var(--volti-crimson)]/50 bg-[var(--volti-crimson)]/10 p-4 text-left transition-colors hover:bg-[var(--volti-crimson)]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-crimson)]"
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--volti-crimson)]">
                <ZapOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t.scenario3GridBtn}
              </span>
              <span className="text-xs text-[var(--volti-ink-muted)]">
                {t.scenario3GridSub}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onLaunchDemoSession('hybrid_storage')}
              className="flex min-h-[64px] flex-col items-start justify-center gap-1 rounded-xl border border-[var(--volti-emerald)]/50 bg-[var(--volti-emerald)]/10 p-4 text-left transition-colors hover:bg-[var(--volti-emerald)]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--volti-emerald)]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t.scenario3HybridBtn}
              </span>
              <span className="text-xs text-[var(--volti-ink-muted)]">
                {t.scenario3HybridSub}
              </span>
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-6">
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
            onVerifyPin={(pin) => void socket.verifyPinAndActivate(pin)}
          />

          <ChaosSimulatorButton
            canTriggerChaos={canTriggerChaos}
            isBusy={socket.isBusy}
            feederStatus={socket.feeder?.current_status}
            onTriggerFeederOutage={() => void socket.simulateFeederOutage()}
            onTriggerHostFault={() => void socket.simulateHostFault()}
          />
        </div>
      )}
    </div>
  );
}
