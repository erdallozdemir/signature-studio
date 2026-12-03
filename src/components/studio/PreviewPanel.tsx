"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mail, Moon, PenLine, Sun } from "lucide-react";
import { format, usePreferences } from "@/i18n";
import { GMAIL_SIGNATURE_LIMIT, gmailLimitStatus } from "@/lib/signature/generate";
import { buildPreviewDocument, type PreviewBackground } from "@/lib/signature/preview";
import type { GenerateResult, SignatureWarning } from "@/lib/signature/types";
import { Button, cx, Notice, Segmented } from "../ui";

interface Props {
  result: GenerateResult;
  estimate: GenerateResult;
  hasLocalImages: boolean;
  socialAsText: boolean;
  senderName: string;
  senderEmail: string;
  onFillSample: () => void;
}

function PreviewFrame({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(160);
  const observer = useRef<ResizeObserver | null>(null);

  const measure = useCallback(() => {
    const doc = ref.current?.contentDocument;
    if (!doc?.documentElement) return;
    setHeight(Math.max(120, Math.ceil(doc.documentElement.scrollHeight)));
  }, []);

  const onLoad = useCallback(() => {
    const doc = ref.current?.contentDocument;
    if (!doc) return;
    measure();
    // Links never navigate from the preview.
    doc.addEventListener("click", (event) => {
      if ((event.target as Element | null)?.closest?.("a")) event.preventDefault();
    });
    observer.current?.disconnect();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(doc.body);
    doc.querySelectorAll("img").forEach((img) => img.addEventListener("load", measure));
  }, [measure]);

  useEffect(() => () => observer.current?.disconnect(), []);

  return (
    <iframe
      ref={ref}
      title={title}
      // No allow-scripts: nothing inside the preview can run code. allow-same-origin
      // only lets the app measure the content height and resolve local icons.
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
      srcDoc={html}
      onLoad={onLoad}
      className="block w-full border-0"
      style={{ height }}
      data-testid="preview-frame"
    />
  );
}

const FIELD_WARNINGS = new Set<SignatureWarning["code"]>([
  "phoneMissingCountryCode",
  "phoneInvalid",
  "emailInvalid",
  "urlInvalid",
  "socialInvalid",
]);

export function PreviewPanel({ result, estimate, hasLocalImages, socialAsText, senderName, senderEmail, onFillSample }: Props) {
  const { t, locale } = usePreferences();
  const [background, setBackground] = useState<PreviewBackground>("light");
  const [view, setView] = useState<"signature" | "email">("signature");

  const doc = buildPreviewDocument(
    result.html,
    background,
    view === "email" ? { greeting: t.preview.emailGreeting, body: t.preview.emailBody, closing: t.preview.emailClosing } : null,
  );

  const count = estimate.charCount;
  const ratio = count / GMAIL_SIGNATURE_LIMIT;
  const level = gmailLimitStatus(count);
  const numberFormat = new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-US");

  const fieldLabel = (warning: SignatureWarning): string => {
    const field = warning.field;
    if (!field) return "";
    const details = t.details as unknown as Record<string, string>;
    const social = t.social.platforms as Record<string, string>;
    if (field === "website" && warning.code === "socialInvalid") return social.website ?? "";
    return details[field] ?? social[field] ?? "";
  };
  const fieldWarnings = result.warnings.filter((w) => FIELD_WARNINGS.has(w.code));
  const warningText = (warning: SignatureWarning) =>
    warning.code === "socialInvalid" ? t.validation.socialInvalid : t.validation[warning.code as keyof typeof t.validation];

  return (
    <section aria-labelledby="preview-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 id="preview-heading" className="font-display text-[30px] leading-none tracking-[-0.01em]">
          {t.preview.heading}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Segmented
            label={t.preview.view}
            hideLabel
            size="sm"
            value={view}
            onValueChange={setView}
            options={[
              { value: "signature", label: t.preview.signatureOnly, icon: <PenLine /> },
              { value: "email", label: t.preview.inEmail, icon: <Mail /> },
            ]}
          />
          <Segmented
            label={t.preview.background}
            hideLabel
            size="sm"
            value={background}
            onValueChange={setBackground}
            options={[
              { value: "light", label: t.preview.light, icon: <Sun /> },
              { value: "dark", label: t.preview.dark, icon: <Moon /> },
            ]}
          />
        </div>
      </div>

      <div
        className={cx(
          "overflow-hidden rounded-lg border shadow-sheet",
          background === "dark" ? "border-[#3a3a3a] bg-[#1f1f1f]" : "border-line bg-white",
        )}
      >
        {view === "email" ? (
          <dl
            className={cx(
              "grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 border-b px-6 py-3.5 text-[13px]",
              background === "dark" ? "border-[#3a3a3a] text-[#c9c9c9]" : "border-[#e6e3dc] text-[#4a4a4a]",
            )}
          >
            <dt className="font-medium opacity-70">{t.preview.emailFrom}</dt>
            <dd className="truncate">
              {senderName || "—"} {senderEmail ? <span className="opacity-70">&lt;{senderEmail}&gt;</span> : null}
            </dd>
            <dt className="font-medium opacity-70">{t.preview.emailTo}</dt>
            <dd className="truncate">{t.preview.emailRecipient}</dd>
            <dt className="font-medium opacity-70">{t.preview.emailSubject}</dt>
            <dd className="truncate font-semibold">{t.preview.emailSubjectSample}</dd>
          </dl>
        ) : null}
        {result.html ? (
          <PreviewFrame html={doc} title={t.preview.frameTitle} />
        ) : (
          <div className={cx("flex flex-col items-start gap-3 px-6 py-10", background === "dark" ? "text-[#c9c9c9]" : "text-[#4a4a4a]")}>
            <p className="text-[14.5px]">{t.preview.empty}</p>
            <Button size="sm" onClick={onFillSample}>
              {t.data.loadSample}
            </Button>
          </div>
        )}
      </div>

      <p className="mt-2.5 text-[12.5px] leading-snug text-ink-3">{t.preview.disclaimer}</p>

      {result.html && (hasLocalImages || socialAsText) ? (
        <Notice className="mt-4">
          <p className="font-medium text-ink">{t.preview.differences}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {hasLocalImages ? <li>{t.preview.diffLocalImages}</li> : null}
            {socialAsText ? <li>{t.preview.diffSocialText}</li> : null}
          </ul>
        </Notice>
      ) : null}

      {fieldWarnings.length > 0 ? (
        <Notice tone="caution" className="mt-3">
          <p className="font-medium">{t.warnings.heading}</p>
          <ul className="mt-1 space-y-1">
            {fieldWarnings.map((warning, index) => (
              <li key={`${warning.code}-${warning.field}-${index}`}>
                <span className="font-medium">{fieldLabel(warning)}:</span> {warningText(warning)}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <div className="mt-5" data-testid="gmail-meter" data-level={level}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="eyebrow">{t.meter.label}</span>
          <span className={cx("text-[13px] tabular-nums", level === "over" ? "text-signal" : level === "near" ? "text-caution" : "text-ink-2")}>
            {format(t.meter.value, { count: numberFormat.format(count), limit: numberFormat.format(GMAIL_SIGNATURE_LIMIT) })}
          </span>
        </div>
        <div
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2"
          role="meter"
          aria-label={t.meter.label}
          aria-valuemin={0}
          aria-valuemax={GMAIL_SIGNATURE_LIMIT}
          aria-valuenow={Math.min(count, GMAIL_SIGNATURE_LIMIT)}
          aria-valuetext={format(t.meter.value, { count, limit: GMAIL_SIGNATURE_LIMIT })}
        >
          <div
            className={cx("h-full rounded-full transition-[width]", level === "over" ? "bg-signal" : level === "near" ? "bg-caution" : "bg-accent")}
            style={{ width: `${Math.min(100, ratio * 100)}%` }}
          />
        </div>
        <p className={cx("mt-1.5 text-[12.5px] leading-snug", level === "ok" ? "text-ink-3" : level === "near" ? "text-caution" : "text-signal")}>
          {t.meter[level]} {t.meter.note}
        </p>
      </div>
    </section>
  );
}
