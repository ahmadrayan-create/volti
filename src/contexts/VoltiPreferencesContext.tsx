import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  TRANSLATIONS,
  type VoltiLanguage,
  type VoltiTranslationSet,
} from '../i18n/translations';

export type VoltiThemeMode = 'obsidian' | 'sunlight' | 'auto';
export type ResolvedTheme = 'obsidian' | 'sunlight';

interface VoltiPreferencesContextValue {
  themeMode: VoltiThemeMode;
  resolvedTheme: ResolvedTheme;
  setThemeMode: (mode: VoltiThemeMode) => void;
  cycleThemeMode: () => void;
  language: VoltiLanguage;
  setLanguage: (lang: VoltiLanguage) => void;
  cycleLanguage: () => void;
  t: VoltiTranslationSet;
  isRtl: boolean;
}

const THEME_STORAGE_KEY = 'volti_theme_mode';
const LANG_STORAGE_KEY = 'volti_language';

const VoltiPreferencesContext = createContext<VoltiPreferencesContextValue | null>(
  null,
);

function readStoredTheme(): VoltiThemeMode {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'obsidian' || val === 'sunlight' || val === 'auto') return val;
  } catch {
    // ignore storage errors
  }
  return 'obsidian';
}

function readStoredLanguage(): VoltiLanguage {
  try {
    const val = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (val === 'en' || val === 'ur' || val === 'roman') return val;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function VoltiPreferencesProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<VoltiThemeMode>(readStoredTheme);
  const [language, setLanguageState] = useState<VoltiLanguage>(readStoredLanguage);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (evt: MediaQueryListEvent) => setSystemPrefersDark(evt.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: ResolvedTheme =
    themeMode === 'auto'
      ? systemPrefersDark
        ? 'obsidian'
        : 'sunlight'
      : themeMode;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'obsidian') {
      root.classList.add('dark');
      root.classList.remove('sunlight-mode');
    } else {
      root.classList.remove('dark');
      root.classList.add('sunlight-mode');
    }
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.lang = language === 'ur' ? 'ur' : 'en';
  }, [language]);

  const setThemeMode = useCallback((mode: VoltiThemeMode) => {
    setThemeModeState(mode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  const cycleThemeMode = useCallback(() => {
    setThemeModeState((prev) => {
      const next: VoltiThemeMode =
        prev === 'obsidian' ? 'sunlight' : prev === 'sunlight' ? 'auto' : 'obsidian';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setLanguage = useCallback((lang: VoltiLanguage) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, []);

  const cycleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const next: VoltiLanguage =
        prev === 'en' ? 'ur' : prev === 'ur' ? 'roman' : 'en';
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const value = useMemo<VoltiPreferencesContextValue>(
    () => ({
      themeMode,
      resolvedTheme,
      setThemeMode,
      cycleThemeMode,
      language,
      setLanguage,
      cycleLanguage,
      t: TRANSLATIONS[language],
      isRtl: language === 'ur',
    }),
    [
      themeMode,
      resolvedTheme,
      setThemeMode,
      cycleThemeMode,
      language,
      setLanguage,
      cycleLanguage,
    ],
  );

  return (
    <VoltiPreferencesContext.Provider value={value}>
      {children}
    </VoltiPreferencesContext.Provider>
  );
}

export function useVoltiPreferences() {
  const ctx = useContext(VoltiPreferencesContext);
  if (!ctx) {
    throw new Error('useVoltiPreferences must be used within VoltiPreferencesProvider');
  }
  return ctx;
}
