"use client";

import { Moon, Sun } from "lucide-react";
import { usePreferences } from "@/i18n";

export function Header() {
  const { t, locale, setLocale, theme, setTheme } = usePreferences();
  const nextTheme = theme === "dark" ? "light" : "dark";
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-line bg-paper">
      <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <p className="relative shrink-0 font-display text-[26px] italic leading-none tracking-[-0.015em] text-ink">
            Signature
            <span className="ml-1.5 align-[3px] font-sans text-[11px] font-semibold not-italic uppercase tracking-[0.16em] text-accent">
              Studio
            </span>
          </p>
          <p className="hidden truncate border-l border-line pl-3 text-[13px] text-ink-3 md:block">{t.app.tagline}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <div role="group" aria-label={t.app.language} className="flex rounded-md border border-line bg-surface-2 p-0.5">
            {(["en", "tr"] as const).map((code) => (
              <button
                key={code}
                type="button"
                lang={code}
                aria-pressed={locale === code}
                onClick={() => setLocale(code)}
                className={`min-h-8 min-w-10 rounded-[5px] px-2 text-[12.5px] font-semibold tracking-[0.06em] transition-colors ${
                  locale === code ? "bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.12)]" : "text-ink-3 hover:text-ink"
                }`}
              >
                {code.toUpperCase()}
                <span className="sr-only">{code === "en" ? " — English" : " — Türkçe"}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setTheme(nextTheme)}
            aria-label={theme === "dark" ? t.app.switchToLight : t.app.switchToDark}
            title={theme === "dark" ? t.app.switchToLight : t.app.switchToDark}
            className="inline-flex size-9 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            {theme === "dark" ? <Sun className="size-[18px]" aria-hidden="true" /> : <Moon className="size-[18px]" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
