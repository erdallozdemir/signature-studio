"use client";

import { useId, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { format, usePreferences } from "@/i18n";
import { contrastRatio, normalizeHex } from "@/lib/security/color";
import { DEFAULT_DESIGN, LIMITS } from "@/lib/signature/defaults";
import { FONT_STACKS } from "@/lib/signature/fonts";
import { FONT_IDS, TEMPLATE_IDS, type DesignSettings, type FontId, type LabelLanguage, type TemplateId } from "@/lib/signature/types";
import { useToast } from "../Toaster";
import { Button, cx, FieldShell, Group, Notice, SectionHeading, Slider } from "../ui";

interface Props {
  design: DesignSettings;
  onChange: (updater: (previous: DesignSettings) => DesignSettings) => void;
}

const ACCENT_PRESETS = ["#1f5c4a", "#1d4ed8", "#0f766e", "#7c2d12", "#9d174d", "#4338ca", "#a16207", "#24231f"];
const TEXT_PRESETS = ["#24231f", "#1f2937", "#334155", "#3f3f46", "#111111"];

/** Small wireframes that show how each template is laid out. */
function TemplateSketch({ id }: { id: TemplateId }) {
  const line = (w: string, strong = false, accent = false) => (
    <span className={cx("block h-[4px] rounded-full", w, accent ? "bg-accent" : strong ? "bg-ink-2" : "bg-line-strong")} />
  );
  const sketches: Record<TemplateId, ReactNode> = {
    classic: (
      <div className="flex h-full items-center gap-2">
        <span className="size-7 shrink-0 rounded-full bg-line-strong" />
        <div className="flex h-full flex-col justify-center gap-[5px] border-l-2 border-accent pl-2">
          {line("w-14", true)}
          {line("w-10")}
          {line("w-9", false, true)}
          {line("w-12")}
        </div>
      </div>
    ),
    corporate: (
      <div className="flex h-full flex-col justify-center gap-1.5">
        <span className="block h-[7px] w-10 rounded-sm bg-ink-2" />
        <span className="block h-[2px] w-full bg-accent" />
        <div className="flex gap-2">
          <div className="flex flex-col gap-[5px]">
            {line("w-12", true)}
            {line("w-9")}
          </div>
          <div className="flex flex-col gap-[5px] border-l border-line-strong pl-2">
            {line("w-10")}
            {line("w-8")}
          </div>
        </div>
      </div>
    ),
    minimal: (
      <div className="flex h-full flex-col justify-center gap-[5px]">
        {line("w-14", true)}
        {line("w-20")}
        <div className="flex gap-1">
          {line("w-6")}
          {line("w-6")}
          {line("w-6")}
        </div>
      </div>
    ),
    modern: (
      <div className="flex h-full items-center gap-2.5">
        <span className="size-9 shrink-0 rounded-full bg-line-strong" />
        <div className="flex flex-col gap-[5px]">
          {line("w-14", false, true)}
          {line("w-10")}
          <span className="block h-[3px] w-4 bg-accent" />
          <div className="flex gap-1">
            <span className="size-2 rounded-full bg-ink-2" />
            <span className="size-2 rounded-full bg-ink-2" />
            <span className="size-2 rounded-full bg-ink-2" />
          </div>
        </div>
      </div>
    ),
  };
  return <div className="h-14 w-full">{sketches[id]}</div>;
}

function ColorField({
  label,
  value,
  presets,
  onValueChange,
  hexLabel,
}: {
  label: string;
  value: string;
  presets: string[];
  onValueChange: (value: string) => void;
  hexLabel: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  const invalid = normalizeHex(draft) === null;
  return (
    <FieldShell id={id} label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          className="swatch shrink-0"
          value={value}
          aria-label={label}
          onChange={(event) => onValueChange(event.target.value.toLowerCase())}
        />
        <input
          id={id}
          className="field-input max-w-[120px] font-mono text-[14px] uppercase"
          value={draft}
          maxLength={7}
          aria-label={`${label} — ${hexLabel}`}
          aria-invalid={invalid || undefined}
          spellCheck={false}
          onChange={(event) => {
            const next = event.target.value.trim();
            setDraft(next);
            const hex = normalizeHex(next.startsWith("#") ? next : `#${next}`);
            if (hex) onValueChange(hex);
          }}
          onBlur={() => setDraft(value)}
        />
        <div className="flex min-w-0 flex-wrap gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onValueChange(preset)}
              aria-label={`${label}: ${preset}`}
              aria-pressed={preset === value}
              className={cx(
                "size-6 rounded-full border border-black/10 transition-transform hover:scale-110",
                preset === value && "ring-2 ring-accent ring-offset-2 ring-offset-paper",
              )}
              style={{ backgroundColor: preset }}
            />
          ))}
        </div>
      </div>
    </FieldShell>
  );
}

export function DesignPanel({ design, onChange }: Props) {
  const { t } = usePreferences();
  const notify = useToast();
  const set = <K extends keyof DesignSettings>(key: K) => (value: DesignSettings[K]) =>
    onChange((previous) => ({ ...previous, [key]: value }));
  const px = (value: number) => format(t.design.px, { value });
  const fontId = useId();
  const labelsId = useId();
  const lowContrast = contrastRatio(design.textColor, "#ffffff") < 4.5 || contrastRatio(design.accentColor, "#ffffff") < 3;

  return (
    <div>
      <SectionHeading title={t.design.heading} />
      <div className="grid gap-7">
        <fieldset className="min-w-0">
          <legend className="eyebrow mb-3">{t.design.template}</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {TEMPLATE_IDS.map((id) => {
              const info = t.design.templates[id];
              const selected = design.template === id;
              return (
                <label
                  key={id}
                  className={cx(
                    "relative flex flex-col gap-2 rounded-md border bg-surface p-3 transition-colors",
                    "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]",
                    selected ? "border-accent shadow-[inset_0_0_0_1px_var(--accent)]" : "border-line hover:border-line-strong",
                  )}
                >
                  <input
                    type="radio"
                    name="template"
                    value={id}
                    checked={selected}
                    onChange={() => set("template")(id)}
                    className="sr-only"
                  />
                  <TemplateSketch id={id} />
                  <span className="text-[14.5px] font-semibold text-ink">{info.name}</span>
                  <span className="text-[12.5px] leading-snug text-ink-3">{info.description}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <Group title={t.design.colors}>
          <ColorField label={t.design.accentColor} value={design.accentColor} presets={ACCENT_PRESETS} onValueChange={set("accentColor")} hexLabel={t.design.hexLabel} />
          <ColorField label={t.design.textColor} value={design.textColor} presets={TEXT_PRESETS} onValueChange={set("textColor")} hexLabel={t.design.hexLabel} />
          {lowContrast ? <Notice tone="caution">{t.design.lowContrast}</Notice> : null}
        </Group>

        <Group title={t.design.typography}>
          <FieldShell id={fontId} label={t.design.font} hint={t.design.fontHint}>
            <select
              id={fontId}
              className="field-input"
              value={design.fontFamily}
              onChange={(event) => set("fontFamily")(event.target.value as FontId)}
              aria-describedby={`${fontId}-hint`}
            >
              {FONT_IDS.map((id) => (
                <option key={id} value={id} style={{ fontFamily: FONT_STACKS[id].stack }}>
                  {FONT_STACKS[id].label}
                </option>
              ))}
            </select>
          </FieldShell>
          <Slider label={t.design.nameSize} value={design.nameSize} {...LIMITS.nameSize} onValueChange={set("nameSize")} format={px} />
          <Slider label={t.design.fontSize} value={design.fontSize} {...LIMITS.fontSize} onValueChange={set("fontSize")} format={px} />
          <Slider label={t.design.iconSize} value={design.iconSize} {...LIMITS.iconSize} onValueChange={set("iconSize")} format={px} />
          <FieldShell id={labelsId} label={t.design.labels} hint={t.design.labelsHint}>
            <select
              id={labelsId}
              className="field-input"
              value={design.labelLanguage}
              onChange={(event) => set("labelLanguage")(event.target.value as LabelLanguage)}
              aria-describedby={`${labelsId}-hint`}
            >
              <option value="auto">{t.design.labelsAuto}</option>
              <option value="en">English</option>
              <option value="tr">Türkçe</option>
            </select>
          </FieldShell>
        </Group>

        <div className="border-t border-line pt-5">
          <Button
            icon={<RotateCcw />}
            onClick={() => {
              onChange(() => ({ ...DEFAULT_DESIGN }));
              notify(t.design.resetDone);
            }}
          >
            {t.design.reset}
          </Button>
        </div>
      </div>
    </div>
  );
}
