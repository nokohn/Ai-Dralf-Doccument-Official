import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getTranslations } from '../i18n/translations';
import { ACCENT_PRESETS, type AppLanguage, type ThemeMode } from '../types/document';

interface ThemeContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  accentColor: string;
  setAccentColor: (hex: string) => void;
  t: ReturnType<typeof getTranslations>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem('lhse_lang');
    return saved === 'en' ? 'en' : 'lo';
  });

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('lhse_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [accentColor, setAccentColorState] = useState<string>(() => {
    return localStorage.getItem('lhse_accent') || '#087C60';
  });

  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem('lhse_lang', language);
  }, [language]);

  useEffect(() => {
    if (themeMode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('lhse_theme', themeMode);
  }, [themeMode]);

  useEffect(() => {
    const preset = ACCENT_PRESETS.find((p) => p.primary.toLowerCase() === accentColor.toLowerCase());
    document.documentElement.style.setProperty('--accent-primary', preset?.primary || accentColor);
    document.documentElement.style.setProperty('--accent-dark', preset?.dark || accentColor);
    document.documentElement.style.setProperty('--accent-light', preset?.light || '#E0F4EB');
    localStorage.setItem('lhse_accent', accentColor);
  }, [accentColor]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      language,
      setLanguage: setLanguageState,
      themeMode,
      setThemeMode: setThemeModeState,
      toggleThemeMode: () => setThemeModeState((prev) => (prev === 'light' ? 'dark' : 'light')),
      accentColor,
      setAccentColor: setAccentColorState,
      t: getTranslations(language),
    }),
    [language, themeMode, accentColor]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
