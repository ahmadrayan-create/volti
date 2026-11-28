import { Camera, Mic, Bike } from 'lucide-react';

export function RiderDispatchPlaceholder() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-emerald)]">
            Workspace A · Perception & Arbitrage Intake
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            Rider Dispatch & Voice/Vision Intake
          </h1>
        </div>
        <p className="text-sm text-[var(--volti-ink-muted)]">
          Air University Multan Campus Pilot · Zero-Hardware Telemetry
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Placeholder Dashboard Photo Upload + Urdu Voice Bar */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6">
            <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
              1. Instrument Cluster or Battery Photo
            </h2>
            <p className="mt-1 text-sm text-[var(--volti-ink-muted)]">
              Upload or snap a dashboard cluster photo (Evee, Yadea, Jolta, Metro, Vlektra) for Agent 1 SoC and thermal inspection.
            </p>

            <div className="mt-4 flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] p-6 text-center">
              <Camera
                className="h-8 w-8 text-[var(--volti-ink-muted)]"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-[var(--volti-ink)]">
                Dashboard Vision Dropzone (Prompt 2)
              </p>
              <p className="mt-1 text-xs text-[var(--volti-ink-muted)]">
                Sample Pakistani EV cluster presets and camera capture will be wired here next.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6">
            <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
              2. Urdu / Roman-Urdu Voice Request Bar
            </h2>
            <p className="mt-1 text-sm text-[var(--volti-ink-muted)]">
              Speak naturally in Urdu or Roman-Urdu. Agent 1 extracts origin, destination, and urgency tier.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-h-[48px] flex-1 items-center rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-4 text-sm text-[var(--volti-ink-muted)]">
                “Air University Multan se Bosan Road jana hai, battery 16% reh gayi hai”
              </div>
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-5 py-2.5 text-sm font-semibold text-[var(--volti-ink-muted)] opacity-60 cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>Voice Intake (Prompt 2)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Placeholder Arbitrage Recommendation Preview */}
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
              3. Autonomous Arbitrage Preview
            </h2>
            <Bike className="h-5 w-5 text-[var(--volti-ink-muted)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-sm text-[var(--volti-ink-muted)]">
            Agent 2 ranks solar hosts by zero-outage hybrid storage immunity, tariff savings vs. NEPRA Rs 8.13/kWh, and ambient heat safety.
          </p>

          <dl className="mt-6 space-y-4 border-t border-[var(--volti-border)] pt-5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-[var(--volti-ink-muted)]">Detected SoC</dt>
              <dd className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                -- %
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[var(--volti-ink-muted)]">Recommended Host</dt>
              <dd className="font-semibold text-[var(--volti-ink)]">
                Pending Triage
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[var(--volti-ink-muted)]">Solar Tariff</dt>
              <dd className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                Rs --.-- / kWh
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[var(--volti-ink-muted)]">Thermal Amp Cap</dt>
              <dd className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                -- A
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
