import { Sun, Moon, Zap, Cpu, Building2, Activity } from 'lucide-react';

export type WorkspaceId = 'dispatch' | 'socket' | 'hosts';

interface TopNavProps {
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (workspace: WorkspaceId) => void;
  missionControlOpen: boolean;
  onToggleMissionControl: () => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

const WORKSPACE_ITEMS: { id: WorkspaceId; label: string; shortLabel: string }[] = [
  { id: 'dispatch', label: 'Rider Dispatch', shortLabel: 'Dispatch' },
  { id: 'socket', label: 'Smart Socket', shortLabel: 'Socket' },
  { id: 'hosts', label: 'Host Portal', shortLabel: 'Hosts' },
];

export function TopNav({
  activeWorkspace,
  onSelectWorkspace,
  missionControlOpen,
  onToggleMissionControl,
  isDarkMode,
  onToggleTheme,
}: TopNavProps) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--volti-border)] bg-[var(--volti-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onSelectWorkspace('dispatch');
            }}
            className="font-display text-xl font-extrabold tracking-tight text-[var(--volti-ink)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            VOLTI
          </a>

          {/* Zone 2: 4 concise single-line workspace nav links */}
          <nav
            aria-label="Primary workspaces"
            className="hidden md:flex items-center gap-6"
          >
            {WORKSPACE_ITEMS.map((item) => {
              const isActive = activeWorkspace === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectWorkspace(item.id)}
                  className={`relative py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                    isActive
                      ? 'text-[var(--volti-ink)] underline decoration-2 decoration-[var(--volti-emerald)] underline-offset-8'
                      : 'text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onToggleMissionControl}
              aria-expanded={missionControlOpen}
              className={`relative py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                missionControlOpen
                  ? 'text-[var(--volti-emerald)] underline decoration-2 decoration-[var(--volti-emerald)] underline-offset-8'
                  : 'text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]'
              }`}
            >
              Mission Control
            </button>
          </nav>

          {/* Zone 3: 1 primary action (1-click Sunlight / Obsidian mode toggle) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                isDarkMode
                  ? 'Switch to Sunlight High-Contrast Mode'
                  : 'Switch to Obsidian Mission Control Mode'
              }
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-4 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-[var(--volti-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              {isDarkMode ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span>Sunlight Mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-slate-800" aria-hidden="true" />
                  <span>Obsidian Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar within 15% sticky viewport budget, 44px+ touch targets */}
      <nav
        aria-label="Mobile workspace navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid h-16 grid-cols-4 border-t border-[var(--volti-border)] bg-[var(--volti-surface)]/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => onSelectWorkspace('dispatch')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap ${
            activeWorkspace === 'dispatch'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Zap className="h-5 w-5" aria-hidden="true" />
          <span>Dispatch</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectWorkspace('socket')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap ${
            activeWorkspace === 'socket'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Cpu className="h-5 w-5" aria-hidden="true" />
          <span>Socket</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectWorkspace('hosts')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap ${
            activeWorkspace === 'hosts'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Building2 className="h-5 w-5" aria-hidden="true" />
          <span>Hosts</span>
        </button>

        <button
          type="button"
          onClick={onToggleMissionControl}
          aria-expanded={missionControlOpen}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap ${
            missionControlOpen
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Activity className="h-5 w-5" aria-hidden="true" />
          <span>Control</span>
        </button>
      </nav>
    </>
  );
}
