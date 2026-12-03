// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { en } from "@/i18n/en";
import { tr } from "@/i18n/tr";
import { format } from "@/i18n";
import { fileBaseName } from "@/lib/export/download";
import { DEFAULT_DESIGN, EMPTY_DETAILS, EMPTY_SOCIAL } from "@/lib/signature/defaults";
import { DRAFT_KEY, deleteDraft, loadDraft, loadPreferences, PREFS_KEY, saveDraft, savePreferences } from "@/lib/storage";

function leaves(value: unknown, path = ""): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (typeof value === "string" || typeof value === "function") out.set(path, value);
  else if (Array.isArray(value)) out.set(path, value.length);
  else if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value)) for (const [k, v] of leaves(child, path ? `${path}.${key}` : key)) out.set(k, v);
  return out;
}

describe("translations", () => {
  const enLeaves = leaves(en);
  const trLeaves = leaves(tr);

  it("Turkish covers exactly the English keys", () => {
    expect([...trLeaves.keys()].sort()).toEqual([...enLeaves.keys()].sort());
  });

  it("guide step lists have the same length in both languages", () => {
    for (const [key, value] of enLeaves) if (typeof value === "number") expect(trLeaves.get(key), key).toBe(value);
  });

  it("no string is empty unless it is an optional note", () => {
    for (const [key, value] of [...enLeaves, ...trLeaves]) {
      if (key.endsWith(".note")) continue;
      if (typeof value === "string") expect(value.trim().length, key).toBeGreaterThan(0);
    }
  });

  it("placeholders match between languages", () => {
    const placeholders = (s: unknown) => (typeof s === "string" ? (s.match(/\{\w+\}/g) ?? []).sort() : []);
    for (const [key, value] of enLeaves) expect(placeholders(trLeaves.get(key)), key).toEqual(placeholders(value));
  });

  it("format replaces placeholders", () => {
    expect(format("~{count} / {limit}", { count: 3, limit: "10" })).toBe("~3 / 10");
    expect(format("{missing}", {})).toBe("{missing}");
  });
});

describe("local storage", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("stores only valid preferences", () => {
    savePreferences({ locale: "tr", theme: "dark" });
    expect(loadPreferences()).toEqual({ locale: "tr", theme: "dark" });
    localStorage.setItem(PREFS_KEY, JSON.stringify({ locale: "xx", theme: "<script>" }));
    expect(loadPreferences()).toEqual({ locale: undefined, theme: undefined });
    localStorage.setItem(PREFS_KEY, "{broken");
    expect(loadPreferences()).toEqual({});
  });

  it("does not store a draft unless asked, and deletes it on request", () => {
    expect(loadDraft()).toBeNull();
    const data = { details: { ...EMPTY_DETAILS, fullName: "A" }, social: EMPTY_SOCIAL, design: DEFAULT_DESIGN, images: {} };
    expect(saveDraft(data)).toBe(true);
    expect(loadDraft()?.details.fullName).toBe("A");
    deleteDraft();
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("discards a tampered draft", () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ format: "signature-studio/settings", version: 1, details: { x: 1 }, social: {}, design: {} }));
    expect(loadDraft()).toBeNull();
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("survives storage that throws (private mode / blocked)", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceeded");
    });
    expect(loadPreferences()).toEqual({});
    expect(loadDraft()).toBeNull();
    expect(saveDraft({ details: EMPTY_DETAILS, social: EMPTY_SOCIAL, design: DEFAULT_DESIGN, images: {} })).toBe(false);
  });
});

describe("file names", () => {
  it("are ASCII-safe", () => {
    expect(fileBaseName("Ayşe Yılmaz")).toBe("ayse-yilmaz");
    expect(fileBaseName("../../etc/passwd")).toBe("etc-passwd");
    expect(fileBaseName("")).toBe("signature");
  });
});
