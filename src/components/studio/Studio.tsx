"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Contact, Image as ImageIcon, Palette, Share2 } from "lucide-react";
import { exportIconBaseUrl, PREVIEW_ICON_BASE } from "@/config/icons";
import { useImageAsset } from "@/hooks/useImageAsset";
import { usePreferences } from "@/i18n";
import { parseSettings, serializeSettings, type SettingsData } from "@/lib/export/settings";
import { downloadText, fileBaseName } from "@/lib/export/download";
import { normalizeImageUrl } from "@/lib/security/url";
import { DEFAULT_DESIGN, EMPTY_DETAILS, EMPTY_SOCIAL, SAMPLE_DETAILS } from "@/lib/signature/defaults";
import { generateSignature } from "@/lib/signature/generate";
import type { DesignSettings, GenerateOptions, SignatureDetails, SignatureInput, SocialLinks } from "@/lib/signature/types";
import { deleteDraft, loadDraft, saveDraft } from "@/lib/storage";
import { useToast } from "../Toaster";
import { Segmented, Tabs } from "../ui";
import { DataPanel } from "./DataPanel";
import { DesignPanel } from "./DesignPanel";
import { DetailsPanel } from "./DetailsPanel";
import { ExportPanel } from "./ExportPanel";
import { Footer } from "./Footer";
import { GuidesPanel } from "./GuidesPanel";
import { Header } from "./Header";
import { ImagesPanel } from "./ImagesPanel";
import { PreviewPanel } from "./PreviewPanel";
import { SocialPanel } from "./SocialPanel";

type TabId = "details" | "images" | "social" | "design";
export type ExportUrls = Partial<Record<"logo" | "photo", string>>;

export function Studio() {
  const { t, locale } = usePreferences();
  const notify = useToast();

  const [details, setDetails] = useState<SignatureDetails>(EMPTY_DETAILS);
  const [social, setSocial] = useState<SocialLinks>(EMPTY_SOCIAL);
  const [design, setDesign] = useState<DesignSettings>(DEFAULT_DESIGN);
  const [exportUrls, setExportUrls] = useState<ExportUrls>({});
  const [draftOn, setDraftOn] = useState(false);
  const [tab, setTab] = useState<TabId>("details");
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");

  const logo = useImageAsset("logo", { displayWidth: design.logoWidth, circle: false });
  const photo = useImageAsset("photo", { displayWidth: design.photoSize, circle: design.photoShape === "circle" });

  /* ---------------------------------------------------------- draft (opt-in) */

  const { loadUrl: loadLogoUrl } = logo;
  const { loadUrl: loadPhotoUrl } = photo;
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    // Marks the editor as interactive (used by end-to-end tests to avoid typing before hydration).
    document.documentElement.dataset.ready = "true";
    const draft = loadDraft();
    if (!draft) return;
    /* eslint-disable react-hooks/set-state-in-effect -- restoring an opt-in draft once after mount */
    setDetails(draft.details);
    setSocial(draft.social);
    setDesign(draft.design);
    setDraftOn(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    if (draft.images.logoUrl) void loadLogoUrl(draft.images.logoUrl);
    if (draft.images.photoUrl) void loadPhotoUrl(draft.images.photoUrl);
  }, [loadLogoUrl, loadPhotoUrl]);

  const settingsData = useMemo<SettingsData>(() => {
    const publicUrl = (remote: string | null, override?: string) => {
      const candidate = remote ?? override;
      return candidate && normalizeImageUrl(candidate).ok ? candidate : undefined;
    };
    return {
      details,
      social,
      design,
      images: {
        logoUrl: publicUrl(logo.state.kind === "remote" ? logo.state.remoteUrl : null, logo.state.kind === "local" ? exportUrls.logo : undefined),
        photoUrl: publicUrl(photo.state.kind === "remote" ? photo.state.remoteUrl : null, photo.state.kind === "local" ? exportUrls.photo : undefined),
      },
    };
  }, [details, social, design, exportUrls, logo.state.kind, logo.state.remoteUrl, photo.state.kind, photo.state.remoteUrl]);

  useEffect(() => {
    if (!draftOn) return;
    const timer = window.setTimeout(() => {
      if (!saveDraft(settingsData)) {
        setDraftOn(false);
        notify(t.data.draftUnavailable, "error");
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draftOn, settingsData, notify, t]);

  const toggleDraft = useCallback(
    (on: boolean) => {
      if (on) {
        if (!saveDraft(settingsData)) {
          notify(t.data.draftUnavailable, "error");
          return;
        }
        setDraftOn(true);
        notify(t.data.draftSaved);
      } else {
        deleteDraft();
        setDraftOn(false);
        notify(t.data.draftOff);
      }
    },
    [settingsData, notify, t],
  );

  const removeSavedData = useCallback(() => {
    deleteDraft();
    setDraftOn(false);
    notify(t.data.deleted);
  }, [notify, t]);

  /* ---------------------------------------------------------- generation */

  const labels = design.labelLanguage === "auto" ? locale : design.labelLanguage;
  const input: SignatureInput = useMemo(
    () => ({ details, social, design, logo: logo.signatureImage, photo: photo.signatureImage }),
    [details, social, design, logo.signatureImage, photo.signatureImage],
  );

  const validOverrides = useMemo(() => {
    const result: ExportUrls = {};
    for (const role of ["logo", "photo"] as const) {
      const url = exportUrls[role];
      if (url && normalizeImageUrl(url).ok) result[role] = url;
    }
    return result;
  }, [exportUrls]);

  const preview = useMemo(
    () => generateSignature(input, { client: "gmail", labels, iconBaseUrl: PREVIEW_ICON_BASE, includeLocalImages: true }),
    [input, labels],
  );

  const exportOptions = useCallback(
    (client: GenerateOptions["client"], overrides: ExportUrls): GenerateOptions => ({
      client,
      labels,
      iconBaseUrl: exportIconBaseUrl(),
      includeLocalImages: false,
      localImageOverrides: overrides,
    }),
    [labels],
  );

  const gmailEstimate = useMemo(
    () => generateSignature(input, exportOptions("gmail", validOverrides)),
    [input, exportOptions, validOverrides],
  );

  /* ---------------------------------------------------------- data actions */

  const exportJson = useCallback(() => {
    const file = `${fileBaseName(details.fullName)}-settings.json`;
    downloadText(serializeSettings(settingsData), file, "application/json");
    notify(t.export.downloaded.replace("{file}", file));
  }, [details.fullName, settingsData, notify, t]);

  const importJson = useCallback(
    async (file: File) => {
      if (file.size > 64 * 1024) {
        notify(t.data.importErrors.tooLarge, "error");
        return;
      }
      const result = parseSettings(await file.text());
      if (!result.ok) {
        notify(t.data.importErrors[result.error], "error");
        return;
      }
      setDetails(result.data.details);
      setSocial(result.data.social);
      setDesign(result.data.design);
      if (result.data.images.logoUrl) void logo.loadUrl(result.data.images.logoUrl);
      if (result.data.images.photoUrl) void photo.loadUrl(result.data.images.photoUrl);
      notify(t.data.importDone);
    },
    [logo, photo, notify, t],
  );

  const clearAll = useCallback(() => {
    setDetails(EMPTY_DETAILS);
    setSocial(EMPTY_SOCIAL);
    setExportUrls({});
    logo.remove();
    photo.remove();
    notify(t.data.cleared);
  }, [logo, photo, notify, t]);

  const fillSample = useCallback(() => setDetails(SAMPLE_DETAILS), []);

  /* ---------------------------------------------------------- layout */

  const tabs = [
    { value: "details", label: t.tabs.details, icon: <Contact /> },
    { value: "images", label: t.tabs.images, icon: <ImageIcon /> },
    { value: "social", label: t.tabs.social, icon: <Share2 /> },
    { value: "design", label: t.tabs.design, icon: <Palette /> },
  ] as const;

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#editor"
        className="sr-only z-50 rounded-md bg-ink px-3 py-2 text-paper focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t.app.skipToEditor}
      </a>
      <Header />

      <div className="sticky top-14 z-20 border-b border-line bg-paper px-4 py-2 lg:hidden">
        <Segmented
          label={t.app.mobileViews}
          hideLabel
          value={mobileView}
          onValueChange={setMobileView}
          className="[&>div]:flex [&>div]:w-full [&_label]:flex-1"
          options={[
            { value: "edit", label: t.app.edit },
            { value: "preview", label: t.app.previewAndExport },
          ]}
        />
      </div>

      <main className="flex-1 lg:grid lg:grid-cols-[minmax(400px,470px)_minmax(0,1fr)] xl:grid-cols-[500px_minmax(0,1fr)]">
        <section
          id="editor"
          aria-label={t.app.edit}
          tabIndex={-1}
          className={`${mobileView === "edit" ? "block" : "hidden"} min-w-0 border-line lg:sticky lg:top-14 lg:block lg:h-[calc(100dvh-3.5rem)] lg:overflow-y-auto lg:border-r`}
        >
          <div className="sticky top-[6.5rem] z-10 border-b border-line bg-paper px-2 sm:px-4 lg:top-0 lg:px-5">
            <Tabs label={t.tabs.label} value={tab} onValueChange={setTab} tabs={tabs} idPrefix="editor" />
          </div>
          <div
            role="tabpanel"
            id={`editor-panel-${tab}`}
            aria-labelledby={`editor-tab-${tab}`}
            className="mx-auto max-w-[600px] px-4 pb-16 pt-6 sm:px-6"
          >
            {tab === "details" && <DetailsPanel details={details} onChange={setDetails} />}
            {tab === "images" && <ImagesPanel logo={logo} photo={photo} design={design} onDesignChange={setDesign} />}
            {tab === "social" && <SocialPanel social={social} onChange={setSocial} />}
            {tab === "design" && <DesignPanel design={design} onChange={setDesign} />}
          </div>
        </section>

        <section
          aria-label={t.app.previewAndExport}
          className={`${mobileView === "preview" ? "block" : "hidden"} min-w-0 lg:block lg:h-[calc(100dvh-3.5rem)] lg:overflow-y-auto`}
        >
          <div className="mx-auto flex max-w-[920px] flex-col gap-10 px-4 pb-10 pt-6 sm:px-6 lg:px-10 lg:pt-8">
            <PreviewPanel
              result={preview}
              estimate={gmailEstimate}
              hasLocalImages={logo.state.kind === "local" || photo.state.kind === "local"}
              socialAsText={gmailEstimate.warnings.some((w) => w.code === "socialAsText")}
              senderName={details.fullName}
              senderEmail={details.email}
              onFillSample={fillSample}
            />
            <ExportPanel
              input={input}
              exportOptions={exportOptions}
              logo={logo}
              photo={photo}
              exportUrls={exportUrls}
              onExportUrlsChange={setExportUrls}
              fileName={fileBaseName(details.fullName)}
              onShowGuide={() => document.getElementById("guides")?.scrollIntoView({ behavior: "smooth" })}
            />
            <GuidesPanel />
            <DataPanel
              draftOn={draftOn}
              onToggleDraft={toggleDraft}
              onDeleteSaved={removeSavedData}
              onExportJson={exportJson}
              onImportJson={importJson}
              onClearAll={clearAll}
              onFillSample={fillSample}
            />
            <Footer />
          </div>
        </section>
      </main>
    </div>
  );
}
