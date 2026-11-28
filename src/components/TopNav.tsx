import {
  Activity,
  Building2,
  Cpu,
  Globe,
  Monitor,
  Moon,
  Sun,
  Zap,
} from 'lucide-react';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

export type WorkspaceId = 'dispatch' | 'socket' | 'hosts';

interface TopNavProps {
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (workspace: WorkspaceId) => void;
  missionControlOpen: boolean;
  onToggleMissionControl: () => void;
}

export function TopNav({
  activeWorkspace,
  onSelectWorkspace,
  missionControlOpen,
  onToggleMissionControl,
}: TopNavProps) {
  const { themeMode, cycleThemeMode, language, cycleLanguage, t } =
    useVoltiPreferences();

  const workspaceItems: { id: WorkspaceId; label: string }[] = [
    { id: 'dispatch', label: t.navDispatch },
    { id: 'socket', label: t.navSocket },
    { id: 'hosts', label: t.navHosts },
  ];

  const themeLabelText =
    themeMode === 'obsidian'
      ? t.themeObsidian
      : themeMode === 'sunlight'
        ? t.themeSunlight
        : t.themeAuto;

  const langLabelText =
    language === 'en'
      ? t.langEnglish
      : language === 'ur'
        ? t.langUrdu
        : t.langRoman;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--volti-border)] bg-[var(--volti-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-[60px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Single-element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onSelectWorkspace('dispatch');
            }}
            className="inline-flex min-h-[44px] items-center font-display text-xl font-extrabold tracking-tight text-[var(--volti-ink)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            VOLTI
          </a>

          {/* Zone 2: Concise single-line workspace nav links */}
          <nav
            aria-label="Primary workspaces"
            className="hidden md:flex items-center gap-5"
          >
            {workspaceItems.map((item) => {
              const isActive = activeWorkspace === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectWorkspace(item.id)}
                  className={`relative inline-flex min-h-[44px] items-center py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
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
              className={`relative inline-flex min-h-[44px] items-center py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                missionControlOpen
                  ? 'text-[var(--volti-emerald)] underline decoration-2 decoration-[var(--volti-emerald)] underline-offset-8'
                  : 'text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]'
              }`}
            >
              {t.navMissionControl}
            </button>
          </nav>

          {/* Zone 3: Persistent Language (EN / Urdu / Roman) + 3-State Theme (Obsidian / Sunlight / Auto) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cycleLanguage}
              aria-label={`${t.langLabel}: ${langLabelText}`}
              title={`${t.langLabel}: ${langLabelText}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-[var(--volti-emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <Globe className="h-4 w-4 text-[var(--volti-emerald)] shrink-0" aria-hidden="true" />
              <span>{langLabelText}</span>
            </button>

            <button
              type="button"
              onClick={cycleThemeMode}
              aria-label={`${t.themeLabel}: ${themeLabelText}`}
              title={`${t.themeLabel}: ${themeLabelText}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-[var(--volti-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              {themeMode === 'obsidian' ? (
                <Moon className="h-4 w-4 text-[var(--volti-emerald)] shrink-0" aria-hidden="true" />
              ) : themeMode === 'sunlight' ? (
                <Sun className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
              ) : (
                <Monitor className="h-4 w-4 text-[var(--volti-ink)] shrink-0" aria-hidden="true" />
              )}
              <span>{themeLabelText}</span>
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
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--volti-emerald)] ${
            activeWorkspace === 'dispatch'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Zap className="h-5 w-5" aria-hidden="true" />
          <span>{t.navDispatchShort}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectWorkspace('socket')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--volti-emerald)] ${
            activeWorkspace === 'socket'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Cpu className="h-5 w-5" aria-hidden="true" />
          <span>{t.navSocketShort}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectWorkspace('hosts')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--volti-emerald)] ${
            activeWorkspace === 'hosts'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Building2 className="h-5 w-5" aria-hidden="true" />
          <span>{t.navHostsShort}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMissionControl}
          aria-expanded={missionControlOpen}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--volti-emerald)] ${
            missionControlOpen
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Activity className="h-5 w-5" aria-hidden="true" />
          <span>{t.navControlShort}</span>
        </button>
      </nav>
    </>
  );
}
