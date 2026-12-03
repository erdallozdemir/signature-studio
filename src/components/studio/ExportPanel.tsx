"use client";

import { useEffect, useRef, useState } from "react";
import { Code2, Download, FileText, Mail } from "lucide-react";
import type { ImageAsset } from "@/hooks/useImageAsset";
import { format, usePreferences } from "@/i18n";
import { copyRich, copyText } from "@/lib/export/clipboard";
import { downloadBlob, downloadText } from "@/lib/export/download";
import { normalizeImageUrl } from "@/lib/security/url";
import { generateSignature, wrapHtmlDocument } from "@/lib/signature/generate";
import { buildPreviewDocument } from "@/lib/signature/preview";
import type { GenerateOptions, SignatureInput } from "@/lib/signature/types";
import { useToast } from "../Toaster";
import { Button, cx, Dialog } from "../ui";
import type { ExportUrls } from "./Studio";

type Action = "gmail" | "outlook" | "html" | "download" | "text";

interface Props {
  input: SignatureInput;
  exportOptions: (client: GenerateOptions["client"], overrides: ExportUrls) => GenerateOptions;
  logo: ImageAsset;
  photo: ImageAsset;
  exportUrls: ExportUrls;
  onExportUrlsChange: (urls: ExportUrls) => void;
  fileName: string;
  onShowGuide: () => void;
}

type Manual = { kind: "rich"; html: string } | { kind: "text"; text: string };

export function ExportPanel({ input, exportOptions, logo, photo, exportUrls, onExportUrlsChange, fileName, onShowGuide }: Props) {
  const { t } = usePreferences();
  const notify = useToast();
  const [pending, setPending] = useState<Action | null>(null);
  const [manual, setManual] = useState<Manual | null>(null);

  const localRoles = (["logo", "photo"] as const).filter((role) => (role === "logo" ? logo : photo).state.kind === "local");

  const run = async (action: Action, overrides: ExportUrls) => {
    const client = action === "outlook" || action === "download" ? "outlook" : "gmail";
    const result = generateSignature(input, exportOptions(client, overrides));
    if (!result.html) {
      notify(t.export.nothing, "error");
      return;
    }
    switch (action) {
      case "gmail":
      case "outlook": {
        const outcome = await copyRich(result.html, result.text);
        if (outcome === "copied") notify(t.export.copiedRich);
        else setManual({ kind: "rich", html: result.html });
        break;
      }
      case "html": {
        const outcome = await copyText(result.html);
        if (outcome === "copied") notify(t.export.copiedHtmlSource);
        else setManual({ kind: "text", text: result.html });
        break;
      }
      case "download": {
        const file = `${fileName}.htm`;
        downloadText(wrapHtmlDocument(result.html, input.details.fullName), file, "text/html;charset=utf-8");
        notify(format(t.export.downloaded, { file }));
        break;
      }
      case "text": {
        const outcome = await copyText(result.text);
        if (outcome === "copied") notify(t.export.copiedText);
        else setManual({ kind: "text", text: result.text });
        break;
      }
    }
  };

  const onAction = (action: Action) => {
    if (action !== "text" && localRoles.length > 0) setPending(action);
    else void run(action, {});
  };

  return (
    <section aria-labelledby="export-heading">
      <h2 id="export-heading" className="eyebrow mb-3">
        {t.export.heading}
      </h2>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="primary" className="min-h-11" icon={<Mail />} onClick={() => onAction("gmail")}>
          {t.export.copyGmail}
        </Button>
        <Button variant="primary" className="min-h-11" icon={<Mail />} onClick={() => onAction("outlook")}>
          {t.export.copyOutlook}
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t.export.more}>
        <Button size="sm" icon={<Code2 />} onClick={() => onAction("html")}>
          {t.export.copyHtml}
        </Button>
        <Button size="sm" icon={<Download />} onClick={() => onAction("download")}>
          {t.export.downloadHtml}
        </Button>
        <Button size="sm" icon={<FileText />} onClick={() => onAction("text")}>
          {t.export.copyText}
        </Button>
      </div>

      {pending ? (
        <LocalImagesDialog
          roles={localRoles}
          initial={exportUrls}
          logo={logo}
          photo={photo}
          onCancel={() => setPending(null)}
          onShowGuide={() => {
            setPending(null);
            onShowGuide();
          }}
          onContinue={(overrides, remember) => {
            const action = pending;
            setPending(null);
            onExportUrlsChange(remember);
            void run(action, overrides);
          }}
        />
      ) : null}

      {manual ? <ManualCopyDialog manual={manual} onClose={() => setManual(null)} /> : null}
    </section>
  );
}

function LocalImagesDialog({
  roles,
  initial,
  logo,
  photo,
  onCancel,
  onContinue,
  onShowGuide,
}: {
  roles: ("logo" | "photo")[];
  initial: ExportUrls;
  logo: ImageAsset;
  photo: ImageAsset;
  onCancel: () => void;
  onContinue: (overrides: ExportUrls, remember: ExportUrls) => void;
  onShowGuide: () => void;
}) {
  const { t } = usePreferences();
  const [mode, setMode] = useState<"url" | "without">(roles.some((role) => initial[role]) ? "url" : "without");
  const [urls, setUrls] = useState<ExportUrls>(initial);
  const [submitted, setSubmitted] = useState(false);

  const imageName = (role: "logo" | "photo") => (role === "logo" ? t.export.imageLogo : t.export.imagePhoto);
  const invalid = roles.filter((role) => !normalizeImageUrl(urls[role] ?? "").ok);

  const submit = () => {
    if (mode === "url") {
      setSubmitted(true);
      if (invalid.length > 0) return;
      const overrides: ExportUrls = {};
      for (const role of roles) overrides[role] = normalizeImageUrl(urls[role] ?? "").ok ? urls[role] : undefined;
      onContinue(overrides, { ...initial, ...overrides });
    } else {
      onContinue({}, initial);
    }
  };

  const option = (value: "url" | "without", title: string, hint: string) => (
    <label
      className={cx(
        "flex gap-3 rounded-md border p-3 transition-colors",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]",
        mode === value ? "border-accent bg-accent-soft/40" : "border-line hover:border-line-strong",
      )}
    >
      <input type="radio" name="local-export" className="check mt-0.5 rounded-full" checked={mode === value} onChange={() => setMode(value)} />
      <span>
        <span className="block text-[14.5px] font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-ink-3">{hint}</span>
      </span>
    </label>
  );

  return (
    <Dialog
      open
      onClose={onCancel}
      title={t.export.localTitle}
      closeLabel={t.export.cancel}
      footer={
        <>
          <Button onClick={onCancel}>{t.export.cancel}</Button>
          <Button variant="primary" onClick={submit} data-testid="local-continue">
            {t.export.continue}
          </Button>
        </>
      }
    >
      <p className="text-[14px] leading-relaxed text-ink-2">{t.export.localIntro}</p>
      <div className="mt-4 grid gap-2.5">
        {option("url", t.export.optionUrl, t.export.optionUrlHint)}
        {mode === "url" ? (
          <div className="grid gap-3 pl-1">
            {roles.map((role) => {
              const value = urls[role] ?? "";
              const showError = submitted && invalid.includes(role);
              return (
                <div key={role} className="flex flex-col gap-1.5">
                  <label htmlFor={`export-url-${role}`} className="text-[13.5px] font-medium text-ink-2">
                    {format(t.export.publicUrl, { image: imageName(role) })}
                  </label>
                  <input
                    id={`export-url-${role}`}
                    className="field-input"
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    value={value}
                    maxLength={2048}
                    aria-invalid={showError || undefined}
                    onChange={(event) => setUrls((current) => ({ ...current, [role]: event.target.value.trim() }))}
                  />
                  {showError ? <p className="text-[13px] text-signal">{t.validation.imageUrlInvalid}</p> : null}
                </div>
              );
            })}
          </div>
        ) : null}
        {option("without", t.export.optionWithout, t.export.optionWithoutHint)}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {roles.map((role) => {
          const { processed, processing } = (role === "logo" ? logo : photo).state;
          if (!processed) return null;
          const ext = processed.format === "jpeg" ? "jpg" : "png";
          return (
            <Button key={role} size="sm" icon={<Download />} disabled={processing} onClick={() => downloadBlob(processed.blob, `${role}@2x.${ext}`)}>
              {t.images.download} ({imageName(role)})
            </Button>
          );
        })}
        <Button size="sm" variant="ghost" onClick={onShowGuide}>
          {t.export.insertGuide}
        </Button>
      </div>
    </Dialog>
  );
}

function ManualCopyDialog({ manual, onClose }: { manual: Manual; onClose: () => void }) {
  const { t } = usePreferences();
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (manual.kind === "text") textRef.current?.select();
  }, [manual]);
  return (
    <Dialog open onClose={onClose} title={t.export.manualTitle} closeLabel={t.export.close} wide footer={<Button onClick={onClose}>{t.export.close}</Button>}>
      <p className="mb-3 text-[14px] leading-relaxed text-ink-2">{t.export.copyFailed}</p>
      <p className="mb-3 text-[13.5px] text-ink-3">{manual.kind === "rich" ? t.export.manualRich : t.export.manualText}</p>
      {manual.kind === "rich" ? (
        <iframe
          title={t.export.manualTitle}
          sandbox="allow-same-origin"
          srcDoc={buildPreviewDocument(manual.html, "light", null)}
          className="h-[300px] w-full rounded-md border border-line bg-white"
        />
      ) : (
        <textarea ref={textRef} readOnly value={manual.text} className="field-input h-[300px] font-mono text-[12.5px]" aria-label={t.export.manualTitle} />
      )}
    </Dialog>
  );
}
