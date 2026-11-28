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
  VOLTI_TRANSLATIONS,
  type VoltiLanguage,
  type VoltiTranslationSet,
} from '../i18n/translations';

export type ThemeMode = 'obsidian' | 'sunlight' | 'auto';

interface VoltiPreferencesContextValue {
  themeMode: ThemeMode;
  effectiveTheme: 'obsidian' | 'sunlight';
  cycleThemeMode: () => void;
  language: VoltiLanguage;
  setLanguage: (lang: VoltiLanguage) => void;
  cycleLanguage: () => void;
  t: VoltiTranslationSet;
}

const VoltiPreferencesContext = createContext<VoltiPreferencesContextValue | null>(
  null,
);

const THEME_STORAGE_KEY = 'volti_theme_mode_v1';
const LANG_STORAGE_KEY = 'volti_language_v1';

export function VoltiPreferencesProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'obsidian' || saved === 'sunlight' || saved === 'auto') {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'obsidian';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [language, setLanguageState] = useState<VoltiLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'ur' || saved === 'roman') {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'en';
  });

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effectiveTheme: 'obsidian' | 'sunlight' =
    themeMode === 'auto'
      ? systemPrefersDark
        ? 'obsidian'
        : 'sunlight'
      : themeMode;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', effectiveTheme === 'obsidian');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // ignore
    }
  }, [effectiveTheme, themeMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  const cycleThemeMode = useCallback(() => {
    setThemeMode((prev) =>
      prev === 'obsidian' ? 'sunlight' : prev === 'sunlight' ? 'auto' : 'obsidian',
    );
  }, []);

  const cycleLanguage = useCallback(() => {
    setLanguageState((prev) =>
      prev === 'en' ? 'ur' : prev === 'ur' ? 'roman' : 'en',
    );
  }, []);

  const value = useMemo<VoltiPreferencesContextValue>(
    () => ({
      themeMode,
      effectiveTheme,
      cycleThemeMode,
      language,
      setLanguage: setLanguageState,
      cycleLanguage,
      t: VOLTI_TRANSLATIONS[language],
    }),
    [cycleLanguage, cycleThemeMode, effectiveTheme, language, themeMode],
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
