"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { loadPreferences, savePreferences, type Theme } from "@/lib/storage";
import type { Locale } from "@/lib/signature/types";
import { en, type Messages } from "./en";
import { tr } from "./tr";

export const DICTIONARIES: Record<Locale, Messages> = { en, tr };

/** Replace `{name}` placeholders. Values are plain text (React escapes them). */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

interface PreferencesValue {
  locale: Locale;
  t: Messages;
  setLocale: (locale: Locale) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

function systemTheme(): Theme {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  // Static HTML is rendered in English/light; stored preferences apply after hydration.
  const [locale, setLocaleState] = useState<Locale>("en");
  const [theme, setThemeState] = useState<Theme>("light");
  const [storedTheme, setStoredTheme] = useState<Theme | undefined>(undefined);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const prefs = loadPreferences();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from localStorage after hydration */
    if (prefs.locale) setLocaleState(prefs.locale);
    setStoredTheme(prefs.theme);
    setThemeState(prefs.theme ?? systemTheme());
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Follow the OS theme until the user picks one explicitly.
  useEffect(() => {
    if (storedTheme) return;
    let media: MediaQueryList;
    try {
      media = window.matchMedia("(prefers-color-scheme: dark)");
    } catch {
      return;
    }
    const onChange = () => setThemeState(media.matches ? "dark" : "light");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [storedTheme]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = locale;
    document.title = DICTIONARIES[locale].meta.title;
  }, [locale, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme, hydrated]);

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      savePreferences({ locale: next, theme: storedTheme });
    },
    [storedTheme],
  );

  const setTheme = useCallback(
    (next: Theme) => {
      setThemeState(next);
      setStoredTheme(next);
      savePreferences({ locale, theme: next });
    },
    [locale],
  );

  const value = useMemo(
    () => ({ locale, t: DICTIONARIES[locale], setLocale, theme, setTheme }),
    [locale, setLocale, theme, setTheme],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("usePreferences must be used inside PreferencesProvider");
  return value;
}
