"use client";

import { useId, useRef, useState, type DragEvent } from "react";
import { Crop, Download, Link2, Loader2, Trash2, Upload } from "lucide-react";
import type { ImageAsset } from "@/hooks/useImageAsset";
import { format, usePreferences } from "@/i18n";
import { downloadBlob } from "@/lib/export/download";
import { normalizeImageUrl } from "@/lib/security/url";
import { LIMITS } from "@/lib/signature/defaults";
import type { DesignSettings } from "@/lib/signature/types";
import { Button, cx, Notice, SectionHeading, Segmented, Slider } from "../ui";
import { Cropper } from "./Cropper";

interface Props {
  logo: ImageAsset;
  photo: ImageAsset;
  design: DesignSettings;
  onDesignChange: (updater: (previous: DesignSettings) => DesignSettings) => void;
}

export function ImagesPanel({ logo, photo, design, onDesignChange }: Props) {
  const { t } = usePreferences();
  const px = (value: number) => format(t.design.px, { value });
  return (
    <div>
      <SectionHeading title={t.images.heading} intro={t.images.intro} />
      <div className="grid gap-8">
        <ImageSlot
          role="logo"
          title={t.images.logo}
          asset={logo}
          controls={
            <Slider
              label={t.images.logoWidth}
              value={design.logoWidth}
              {...LIMITS.logoWidth}
              onValueChange={(logoWidth) => onDesignChange((d) => ({ ...d, logoWidth }))}
              format={px}
            />
          }
        />
        <ImageSlot
          role="photo"
          title={t.images.photo}
          asset={photo}
          controls={
            <>
              <Slider
                label={t.images.photoSize}
                value={design.photoSize}
                {...LIMITS.photoSize}
                onValueChange={(photoSize) => onDesignChange((d) => ({ ...d, photoSize }))}
                format={px}
              />
              <Segmented
                label={t.images.shape}
                size="sm"
                value={design.photoShape}
                onValueChange={(photoShape) => onDesignChange((d) => ({ ...d, photoShape }))}
                options={[
                  { value: "circle", label: t.images.circle },
                  { value: "square", label: t.images.square },
                ]}
              />
              {photo.state.kind === "remote" ? <p className="text-[13px] leading-snug text-ink-3">{t.images.remoteShapeNote}</p> : null}
            </>
          }
        />
      </div>
    </div>
  );
}

function ImageSlot({
  role,
  title,
  asset,
  controls,
}: {
  role: "logo" | "photo";
  title: string;
  asset: ImageAsset;
  controls: React.ReactNode;
}) {
  const { t } = usePreferences();
  const { state } = asset;
  const fileInput = useRef<HTMLInputElement>(null);
  const urlId = useId();
  const [dragging, setDragging] = useState(false);
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [cropping, setCropping] = useState(false);

  const onFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) void asset.loadFile(file);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    onFiles(event.dataTransfer.files);
  };

  const submitUrl = async () => {
    const checked = normalizeImageUrl(url);
    if (!checked.ok) {
      setUrlError(t.validation.imageUrlInvalid);
      return;
    }
    setUrlError(null);
    await asset.loadUrl(checked.url);
  };

  const preview = state.kind === "local" ? state.processed?.url : state.remoteUrl;
  const busy = state.status === "loading" || state.processing;
  const extension = state.processed?.format === "jpeg" ? "jpg" : "png";

  return (
    <section aria-labelledby={`${urlId}-title`} className="border-t border-line pt-4" data-testid={`slot-${role}`}>
      <h3 id={`${urlId}-title`} className="eyebrow mb-3">
        {title}
      </h3>

      {state.status === "ready" && preview ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div
            className={cx(
              "flex h-[120px] w-full shrink-0 items-center justify-center rounded-md border border-line p-3 sm:w-[150px]",
              "bg-[repeating-conic-gradient(var(--surface-2)_0_25%,var(--surface)_0_50%)] bg-[length:14px_14px]",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- blob:/https: preview of the user's own image */}
            <img
              src={preview}
              alt=""
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain"
              data-testid={`${role}-thumb`}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[12px] font-medium text-ink-2">
                {state.kind === "local" ? t.images.localBadge : t.images.remoteBadge}
              </span>
              {busy ? (
                <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-3">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> {t.images.processing}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {state.kind === "local" ? (
                <Button size="sm" icon={<Crop />} onClick={() => setCropping(true)}>
                  {t.images.crop}
                </Button>
              ) : null}
              <Button size="sm" icon={<Upload />} onClick={() => fileInput.current?.click()}>
                {t.images.replace}
              </Button>
              <Button size="sm" variant="danger" icon={<Trash2 />} onClick={asset.remove}>
                {t.images.remove}
              </Button>
            </div>
            {state.kind === "local" && state.processed ? (
              <div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="-ml-2.5"
                  icon={<Download />}
                  disabled={state.processing}
                  onClick={() => state.processed && downloadBlob(state.processed.blob, `${role}@2x.${extension}`)}
                >
                  {t.images.download}
                </Button>
                <p className="text-[12.5px] tabular-nums text-ink-3">
                  {format(t.images.downloadHint, { width: state.processed.width, height: state.processed.height })}
                </p>
              </div>
            ) : null}
            {state.kind === "remote" && !state.editable ? <p className="text-[13px] leading-snug text-ink-3">{t.images.remoteNotEditable}</p> : null}
            {state.kind === "remote" && state.editable ? (
              <div className="flex flex-col items-start gap-1">
                <Button size="sm" icon={<Crop />} onClick={asset.convertToLocal}>
                  {t.images.remoteEditable}
                </Button>
                <p className="text-[12.5px] leading-snug text-ink-3">{t.images.remoteEditableHint}</p>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cx(
            "flex flex-col items-center justify-center gap-1 rounded-md border border-dashed px-4 py-7 text-center transition-colors",
            dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-surface",
          )}
        >
          {busy ? (
            <span className="inline-flex items-center gap-2 text-[14px] text-ink-2">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {t.images.loading}
            </span>
          ) : (
            <>
              <Upload className="mb-1 size-5 text-ink-3" aria-hidden="true" />
              <p className="text-[14px] text-ink-2">
                {t.images.dropHere}{" "}
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="font-semibold text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
                >
                  {t.images.chooseFile}
                </button>
              </p>
              <p className="text-[12.5px] text-ink-3">{t.images.formats}</p>
            </>
          )}
        </div>
      )}

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label={`${title}: ${t.images.chooseFile}`}
        data-testid={`${role}-file`}
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = "";
        }}
      />

      {state.error ? (
        <Notice tone="error" className="mt-3">
          <span role="alert">{t.images.errors[state.error]}</span>
        </Notice>
      ) : null}

      {state.status === "ready" && role === "logo" && state.darkOnTransparent ? (
        <Notice tone="caution" className="mt-3">
          {t.images.darkLogoWarning}
        </Notice>
      ) : null}

      <div className="mt-4 grid gap-4">{controls}</div>

      <details className="group mt-4 rounded-md border border-line bg-surface">
        <summary className="flex min-h-10 items-center gap-2 px-3 text-[13.5px] font-medium text-ink-2 hover:text-ink">
          <Link2 className="size-4 text-ink-3" aria-hidden="true" />
          {t.images.orUrl}
        </summary>
        <div className="grid gap-3 border-t border-line p-3">
          <p className="text-[12.5px] leading-snug text-ink-3">{t.images.urlNotice}</p>
          <div className="flex gap-2">
            <label htmlFor={urlId} className="sr-only">
              {t.images.orUrl}
            </label>
            <input
              id={urlId}
              className="field-input"
              type="url"
              inputMode="url"
              placeholder={t.images.urlPlaceholder}
              value={url}
              maxLength={2048}
              aria-invalid={urlError ? true : undefined}
              aria-describedby={urlError ? `${urlId}-error` : undefined}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void submitUrl();
                }
              }}
            />
            <Button onClick={() => void submitUrl()} disabled={!url.trim()}>
              {t.images.useUrl}
            </Button>
          </div>
          {urlError ? (
            <p id={`${urlId}-error`} className="text-[13px] text-signal">
              {urlError}
            </p>
          ) : null}
        </div>
      </details>

      {cropping && state.sourceUrl && state.natural && state.crop ? (
        <Cropper
          src={state.sourceUrl}
          natural={state.natural}
          initial={state.crop}
          square={role === "photo"}
          onCancel={() => setCropping(false)}
          onApply={(crop) => {
            asset.setCrop(crop);
            setCropping(false);
          }}
        />
      ) : null}
    </section>
  );
}
