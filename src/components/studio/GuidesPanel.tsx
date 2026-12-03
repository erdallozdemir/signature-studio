"use client";

import { useState } from "react";
import { usePreferences } from "@/i18n";
import { Notice } from "../ui";

const CLIENTS = ["gmail", "outlookWeb", "newOutlook", "classicOutlook", "appleMail", "thunderbird", "localImages"] as const;
type ClientId = (typeof CLIENTS)[number];

export function GuidesPanel() {
  const { t } = usePreferences();
  const [client, setClient] = useState<ClientId>("gmail");
  const guide = t.guides.clients[client];

  return (
    <section id="guides" aria-labelledby="guides-heading" className="scroll-mt-6">
      <h2 id="guides-heading" className="font-display text-[30px] leading-none tracking-[-0.01em]">
        {t.guides.heading}
      </h2>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-3">{t.guides.intro}</p>

      <div className="mt-4 grid gap-5 md:grid-cols-[210px_minmax(0,1fr)]">
        <div role="radiogroup" aria-label={t.guides.choose} className="flex flex-wrap gap-1 md:flex-col">
          {CLIENTS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={client === id}
              onClick={() => setClient(id)}
              onKeyDown={(event) => {
                const index = CLIENTS.indexOf(client);
                const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
                if (!delta) return;
                event.preventDefault();
                const next = CLIENTS[(index + delta + CLIENTS.length) % CLIENTS.length]!;
                setClient(next);
                (event.currentTarget.parentElement?.querySelector(`[data-client="${next}"]`) as HTMLElement | null)?.focus();
              }}
              tabIndex={client === id ? 0 : -1}
              data-client={id}
              className={`shrink-0 rounded-md px-3 py-2 text-left text-[14px] font-medium transition-colors md:w-full ${
                client === id ? "bg-surface-2 text-ink shadow-[inset_2px_0_0_var(--accent)]" : "text-ink-3 hover:bg-surface-2/60 hover:text-ink"
              }`}
            >
              {t.guides.clients[id].name}
            </button>
          ))}
        </div>

        <div className="min-w-0 rounded-lg border border-line bg-surface p-5" aria-live="polite">
          <h3 className="text-[16px] font-semibold text-ink">{guide.name}</h3>
          <ol className="steps mt-3 list-decimal space-y-2 pl-5 text-[14.5px] leading-relaxed text-ink-2">
            {guide.steps.map((step) => (
              <li key={step} className="pl-1">
                {step}
              </li>
            ))}
          </ol>
          {guide.note ? <p className="mt-4 text-[13.5px] leading-snug text-ink-3">{guide.note}</p> : null}
          {"advanced" in guide ? (
            <details className="mt-4 rounded-md border border-line bg-paper">
              <summary className="min-h-10 px-3 py-2.5 text-[14px] font-medium text-ink">{guide.advancedTitle}</summary>
              <ul className="list-disc space-y-1.5 border-t border-line py-3 pl-8 pr-4 text-[13.5px] leading-relaxed text-ink-2">
                {guide.advanced.map((item) => (
                  <li key={item} className="break-words">
                    {item}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      </div>
      <Notice className="mt-4">{t.guides.mobileNote}</Notice>
    </section>
  );
}
