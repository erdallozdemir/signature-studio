"use client";

import { useRef } from "react";
import { Eraser, FileDown, FileUp, ShieldCheck, Trash2 } from "lucide-react";
import { usePreferences } from "@/i18n";
import { Button, Checkbox } from "../ui";

interface Props {
  draftOn: boolean;
  onToggleDraft: (on: boolean) => void;
  onDeleteSaved: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onClearAll: () => void;
  onFillSample: () => void;
}

export function DataPanel({ draftOn, onToggleDraft, onDeleteSaved, onExportJson, onImportJson, onClearAll, onFillSample }: Props) {
  const { t } = usePreferences();
  const input = useRef<HTMLInputElement>(null);
  return (
    <section aria-labelledby="data-heading">
      <h2 id="data-heading" className="eyebrow mb-3">
        {t.data.heading}
      </h2>
      <div className="grid gap-5 rounded-lg border border-line bg-surface p-5">
        <p className="flex gap-2.5 text-[14px] leading-relaxed text-ink-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <span>{t.data.privacy}</span>
        </p>
        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-start sm:justify-between">
          <Checkbox label={t.data.saveDraft} hint={t.data.saveDraftHint} checked={draftOn} onCheckedChange={onToggleDraft} />
          <Button size="sm" variant="danger" icon={<Trash2 />} onClick={onDeleteSaved} className="shrink-0 self-start">
            {t.data.deleteDraft}
          </Button>
        </div>
        <div className="border-t border-line pt-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<FileDown />} onClick={onExportJson}>
              {t.data.exportJson}
            </Button>
            <Button size="sm" icon={<FileUp />} onClick={() => input.current?.click()}>
              {t.data.importJson}
            </Button>
            <input
              ref={input}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              tabIndex={-1}
              aria-label={t.data.importJson}
              data-testid="json-file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImportJson(file);
                event.target.value = "";
              }}
            />
          </div>
          <p className="mt-2 text-[13px] leading-snug text-ink-3">{t.data.jsonNote}</p>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button size="sm" variant="ghost" icon={<Eraser />} onClick={onClearAll}>
            {t.data.clearForm}
          </Button>
          <Button size="sm" variant="ghost" onClick={onFillSample}>
            {t.data.loadSample}
          </Button>
        </div>
      </div>
    </section>
  );
}
