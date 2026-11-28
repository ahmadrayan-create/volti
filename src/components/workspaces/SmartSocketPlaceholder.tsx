import { RotateCcw, Zap, ShieldCheck } from 'lucide-react';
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
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-amber)]">
            Workspace B · Digital Twin Hardware & Chaos Recovery
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            Smart Socket Digital Twin & Chaos Simulator
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-[var(--volti-ink-muted)]">
            Escrow Split: 85% Host · 15% Platform
          </span>
          {socket.session && (
            <button
              type="button"
              onClick={socket.resetSession}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--volti-ink)] hover:border-[var(--volti-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Session</span>
            </button>
          )}
        </div>
      </div>

      {!socket.session || !socket.host ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6 space-y-4 lg:col-span-8">
            <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
              No Escrow Session Locked Yet
            </h2>
            <p className="text-sm text-[var(--volti-ink-muted)] leading-relaxed">
              Run a dispatch in Workspace A and click{' '}
              <strong className="text-[var(--volti-ink)]">Confirm & Lock Escrow</strong>, or launch a Scenario 3 digital twin session directly below to test Agent 3&apos;s conditional outage recovery.
            </p>

            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={socket.isBusy}
                onClick={() => onLaunchDemoSession('grid_tied')}
                className="flex min-h-[56px] flex-col items-start justify-center rounded-xl border border-[var(--volti-amber)] bg-[var(--volti-surface-alt)] px-4 py-3 text-left transition-colors hover:border-[var(--volti-ink)] disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--volti-amber)]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Scenario 3: Grid-Tied Mid-Session Outage</span>
                </span>
                <span className="mt-1 text-xs text-[var(--volti-ink-muted)]">
                  Locks Bosan Rd Al-Noor (grid_tied) to test autonomous reroute
                </span>
              </button>

              <button
                type="button"
                disabled={socket.isBusy}
                onClick={() => onLaunchDemoSession('hybrid_storage')}
                className="flex min-h-[56px] flex-col items-start justify-center rounded-xl border border-[var(--volti-emerald)] bg-[var(--volti-surface-alt)] px-4 py-3 text-left transition-colors hover:border-[var(--volti-ink)] disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--volti-emerald)]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hybrid Immunity Test (46°C Cap)</span>
                </span>
                <span className="mt-1 text-xs text-[var(--volti-ink-muted)]">
                  Locks Solar Villa #04 (hybrid_storage) to prove outage immunity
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
