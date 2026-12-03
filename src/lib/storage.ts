/**
 * localStorage access. Every call is wrapped in try/catch: storage can be
 * unavailable (private mode, blocked site data, quota).
 *
 * - Preferences (language, theme) are stored.
 * - The signature draft is stored ONLY when the user turns on "Save draft".
 * - Local images are never written to storage.
 */
import { parseSettings, serializeSettings, type SettingsData } from "./export/settings";
import type { Locale } from "./signature/types";

export const PREFS_KEY = "signature-studio:prefs";
export const DRAFT_KEY = "signature-studio:draft";

export type Theme = "light" | "dark";
export interface Preferences {
  locale?: Locale;
  theme?: Theme;
}

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function loadPreferences(): Preferences {
  const raw = safeGet(PREFS_KEY);
  if (!raw || raw.length > 200) return {};
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    return {
      locale: value.locale === "tr" || value.locale === "en" ? value.locale : undefined,
      theme: value.theme === "light" || value.theme === "dark" ? value.theme : undefined,
    };
  } catch {
    return {};
  }
}

export function savePreferences(prefs: Preferences): void {
  safeSet(PREFS_KEY, JSON.stringify(prefs));
}

export function loadDraft(): SettingsData | null {
  const raw = safeGet(DRAFT_KEY);
  if (!raw) return null;
  const parsed = parseSettings(raw);
  if (!parsed.ok) {
    safeRemove(DRAFT_KEY);
    return null;
  }
  return parsed.data;
}

export function saveDraft(data: SettingsData): boolean {
  return safeSet(DRAFT_KEY, serializeSettings(data));
}

export function deleteDraft(): void {
  safeRemove(DRAFT_KEY);
}
