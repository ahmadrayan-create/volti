import { Pause, Play, SkipForward, Square } from 'lucide-react';
import type { DemoBeatDescriptor } from '../hooks/useDemoChoreographer';

interface DemoChoreographyBarProps {
  currentBeat: DemoBeatDescriptor;
  currentBeatIndex: number;
  totalBeats: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  isPaused: boolean;
  narration: string;
  beatFailureNote?: string | null;
  onTogglePause: () => void;
  onSkipAhead: () => void;
  onExit: () => void;
}

function formatMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DemoChoreographyBar({
  currentBeat,
  currentBeatIndex,
  totalBeats,
  elapsedSeconds,
  remainingSeconds,
  isPaused,
  narration,
  beatFailureNote,
  onTogglePause,
  onSkipAhead,
  onExit,
}: DemoChoreographyBarProps) {
  return (
    <section
      aria-label="Choreographed 3-minute live demo controls"
      className="no-print border-b border-[var(--volti-emerald)]/40 bg-[var(--volti-surface)]"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-mono-tabular font-extrabold text-[var(--volti-emerald)]">
              LIVE DEMO · BEAT {currentBeatIndex + 1}/{totalBeats} ({currentBeat.timeWindow})
            </span>
            <span className="font-bold text-[var(--volti-ink)]">
              {currentBeat.title}
            </span>
            <span className="font-mono-tabular text-[var(--volti-ink-muted)]">
              {formatMMSS(elapsedSeconds)} elapsed · {formatMMSS(remainingSeconds)} left
            </span>
          </div>

          <p className="text-xs font-medium leading-snug text-[var(--volti-ink)]">
            {narration}
          </p>

          {beatFailureNote && (
            <p
              role="status"
              className="rounded-md border border-[var(--volti-amber)]/50 bg-[var(--volti-amber)]/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--volti-amber)]"
            >
              Beat note: {beatFailureNote}
            </p>
          )}

          <div className="flex gap-1.5 pt-0.5" aria-hidden="true">
            {Array.from({ length: totalBeats }).map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  idx < currentBeatIndex
                    ? 'bg-[var(--volti-emerald)]'
                    : idx === currentBeatIndex
                      ? 'bg-[var(--volti-amber)]'
                      : 'bg-[var(--volti-border)]'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePause}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap hover:border-[var(--volti-emerald)]"
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5 text-[var(--volti-emerald)]" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-[var(--volti-amber)]" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={currentBeatIndex >= totalBeats - 1}
            onClick={onSkipAhead}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap hover:border-[var(--volti-emerald)] disabled:opacity-45"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Skip Ahead</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-crimson)]/50 bg-[var(--volti-crimson)]/10 px-3.5 py-2 text-xs font-bold text-[var(--volti-crimson)] whitespace-nowrap hover:bg-[var(--volti-crimson)]/20"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exit Demo</span>
          </button>
        </div>
      </div>
    </section>
  );
}
