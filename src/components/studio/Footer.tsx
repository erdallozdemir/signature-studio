"use client";

import { usePreferences } from "@/i18n";

export function Footer() {
  const { t } = usePreferences();
  return (
    <footer className="border-t border-line pt-5 text-[13px] leading-relaxed text-ink-3">
      <p>
        {t.footer.openSource} {t.footer.noTracking}
      </p>
      <p className="mt-1">© 2026 · {t.footer.madeBy}</p>
    </footer>
  );
}
