import {
  Activity,
  Building2,
  ClipboardCheck,
  Cpu,
  Globe,
  Monitor,
  Moon,
  Play,
  Sun,
  Zap,
} from 'lucide-react';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

export type WorkspaceId = 'dispatch' | 'socket' | 'hosts' | 'judge-proof';

interface TopNavProps {
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (workspace: WorkspaceId) => void;
  missionControlOpen: boolean;
  onToggleMissionControl: () => void;
  demoActive: boolean;
  onStartDemo: () => void;
}

export function TopNav({
  activeWorkspace,
  onSelectWorkspace,
  missionControlOpen,
  onToggleMissionControl,
  demoActive,
  onStartDemo,
}: TopNavProps) {
  const { themeMode, cycleThemeMode, language, cycleLanguage, t } =
    useVoltiPreferences();

  const workspaceItems: { id: WorkspaceId; label: string }[] = [
    { id: 'dispatch', label: t.navDispatch },
    { id: 'socket', label: t.navSocket },
    { id: 'hosts', label: t.navHosts },
    { id: 'judge-proof', label: t.navJudgeProof },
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
      <header className="no-print fixed top-0 left-0 right-0 z-30 border-b border-[var(--volti-border)] bg-[var(--volti-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-[60px] sm:gap-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Single-element wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onSelectWorkspace('dispatch');
            }}
            className="inline-flex min-h-[44px] min-w-[44px] items-center font-display text-lg font-extrabold tracking-tight text-[var(--volti-ink)] whitespace-nowrap shrink-0 sm:text-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            VOLTI
          </a>

          {/* Zone 2: Concise single-line workspace nav links */}
          <nav
            aria-label="Primary workspaces"
            className="hidden md:flex items-center gap-4 lg:gap-5"
          >
            {workspaceItems.map((item) => {
              const isActive = activeWorkspace === item.id;
              return (
                <a
                  key={item.id}
                  href={item.id === 'judge-proof' ? '/judge-proof' : `#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectWorkspace(item.id);
                  }}
                  className={`relative inline-flex min-h-[44px] items-center py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
                    isActive
                      ? 'text-[var(--volti-ink)] underline decoration-2 decoration-[var(--volti-emerald)] underline-offset-8'
                      : 'text-[var(--volti-ink-muted)] hover:text-[var(--volti-ink)]'
                  }`}
                >
                  {item.label}
                </a>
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

          {/* Zone 3: Run Full Demo CTA + Language + Theme */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={demoActive}
              onClick={onStartDemo}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-[var(--volti-emerald-fill)] px-2.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-95 disabled:opacity-65 sm:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {demoActive ? 'Demo Active' : t.navRunDemo}
              </span>
              <span className="sm:hidden">{demoActive ? 'Live' : 'Demo'}</span>
            </button>

            <button
              type="button"
              onClick={cycleLanguage}
              aria-label={`${t.langLabel}: ${langLabelText}`}
              title={`${t.langLabel}: ${langLabelText}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-2 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-[var(--volti-emerald)] sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              <Globe className="h-4 w-4 text-[var(--volti-emerald)] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{langLabelText}</span>
            </button>

            <button
              type="button"
              onClick={cycleThemeMode}
              aria-label={`${t.themeLabel}: ${themeLabelText}`}
              title={`${t.themeLabel}: ${themeLabelText}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-2 py-2 text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-[var(--volti-ink)] sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
            >
              {themeMode === 'obsidian' ? (
                <Moon className="h-4 w-4 text-[var(--volti-emerald)] shrink-0" aria-hidden="true" />
              ) : themeMode === 'sunlight' ? (
                <Sun className="h-4 w-4 text-[var(--volti-amber)] shrink-0" aria-hidden="true" />
              ) : (
                <Monitor className="h-4 w-4 text-[var(--volti-ink)] shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{themeLabelText}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile workspace navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-30 grid h-16 grid-cols-5 border-t border-[var(--volti-border)] bg-[var(--volti-surface)]/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => onSelectWorkspace('dispatch')}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
            activeWorkspace === 'dispatch'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Zap className="h-4 w-4" aria-hidden="true" />
          <span>{t.navDispatchShort}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectWorkspace('socket')}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
            activeWorkspace === 'socket'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Cpu className="h-4 w-4" aria-hidden="true" />
          <span>{t.navSocketShort}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectWorkspace('hosts')}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
            activeWorkspace === 'hosts'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Building2 className="h-4 w-4" aria-hidden="true" />
          <span>{t.navHostsShort}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMissionControl}
          aria-expanded={missionControlOpen}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
            missionControlOpen
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <Activity className="h-4 w-4" aria-hidden="true" />
          <span>{t.navControlShort}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectWorkspace('judge-proof')}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)] ${
            activeWorkspace === 'judge-proof'
              ? 'text-[var(--volti-emerald)]'
              : 'text-[var(--volti-ink-muted)]'
          }`}
        >
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span>{t.navProofShort}</span>
        </button>
      </nav>
    </>
  );
}
