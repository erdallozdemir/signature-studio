"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, AlertTriangle, X } from "lucide-react";
import { usePreferences } from "@/i18n";

type Tone = "success" | "error" | "info";
interface Toast {
  id: number;
  message: string;
  tone: Tone;
}

const ToastContext = createContext<((message: string, tone?: Tone) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = usePreferences();
  const [toast, setToast] = useState<Toast | null>(null);
  const counter = useRef(0);

  const notify = useCallback((message: string, tone: Tone = "success") => {
    counter.current += 1;
    setToast({ id: counter.current, message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.tone === "error" ? 9000 : 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const value = useMemo(() => notify, [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label={t.toast.region}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4 sm:justify-end"
      >
        {toast ? (
          <div
            key={toast.id}
            data-testid="toast"
            data-tone={toast.tone}
            className="pointer-events-auto flex max-w-[440px] items-start gap-3 rounded-md border border-line bg-surface px-4 py-3 text-[14px] text-ink shadow-sheet"
          >
            {toast.tone === "error" ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-signal" aria-hidden="true" />
            ) : (
              <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            )}
            <p className="min-w-0 flex-1 leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="-m-1 inline-flex size-7 shrink-0 items-center justify-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink"
              aria-label={t.toast.dismiss}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}
