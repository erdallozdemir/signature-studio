import { describe, expect, it } from "vitest";
import { MAX_SETTINGS_BYTES, parseSettings, serializeSettings, SETTINGS_FORMAT, type SettingsData } from "@/lib/export/settings";
import { DEFAULT_DESIGN, EMPTY_SOCIAL } from "@/lib/signature/defaults";
import { FULL_DETAILS } from "./helpers";

const DATA: SettingsData = {
  details: { ...FULL_DETAILS },
  social: { ...EMPTY_SOCIAL, github: "octocat" },
  design: { ...DEFAULT_DESIGN, template: "modern", accentColor: "#123abc" },
  images: { logoUrl: "https://cdn.example.com/logo.png" },
};

const base = () => JSON.parse(serializeSettings(DATA)) as Record<string, unknown>;

describe("settings export", () => {
  it("is versioned and round-trips", () => {
    const json = serializeSettings(DATA, new Date("2026-01-01T00:00:00Z"));
    const parsed = JSON.parse(json);
    expect(parsed).toMatchObject({ format: SETTINGS_FORMAT, version: 1, exportedAt: "2026-01-01T00:00:00.000Z" });
    const back = parseSettings(json);
    expect(back).toEqual({ ok: true, data: DATA });
  });

  it("never contains local images, Base64 or blob: URLs", () => {
    const json = serializeSettings({
      ...DATA,
      images: { logoUrl: "blob:http://localhost/123", photoUrl: "data:image/png;base64,AAAA" },
    });
    expect(json).not.toContain("blob:");
    expect(json).not.toContain("data:");
    expect(json).not.toContain("base64");
    expect(JSON.parse(json).images).toBeUndefined();
  });
});

describe("settings import", () => {
  it("rejects non-JSON and wrong formats", () => {
    expect(parseSettings("not json")).toEqual({ ok: false, error: "notJson" });
    expect(parseSettings("[]")).toEqual({ ok: false, error: "wrongFormat" });
    expect(parseSettings("null")).toEqual({ ok: false, error: "wrongFormat" });
    expect(parseSettings(JSON.stringify({ ...base(), format: "other-app" }))).toEqual({ ok: false, error: "wrongFormat" });
    expect(parseSettings(JSON.stringify({ ...base(), version: 99 }))).toEqual({ ok: false, error: "unsupportedVersion" });
  });

  it("rejects oversized files before parsing", () => {
    const huge = JSON.stringify({ ...base(), padding: "x".repeat(MAX_SETTINGS_BYTES) });
    expect(parseSettings(huge)).toEqual({ ok: false, error: "tooLarge" });
  });

  it.each([
    ["unknown top-level key", (d: Record<string, unknown>) => ({ ...d, extra: 1 })],
    ["unknown detail key", (d: Record<string, unknown>) => ({ ...d, details: { ...(d.details as object), evil: "x" } })],
    ["prototype pollution", (d: Record<string, unknown>) => JSON.parse(JSON.stringify(d).replace('"details":{', '"details":{"__proto__":{"polluted":true},'))],
    ["CSS injection in color", (d: Record<string, unknown>) => ({ ...d, design: { ...(d.design as object), accentColor: "red;background:url(x)" } })],
    ["out-of-range size", (d: Record<string, unknown>) => ({ ...d, design: { ...(d.design as object), nameSize: 500 } })],
    ["non-integer size", (d: Record<string, unknown>) => ({ ...d, design: { ...(d.design as object), fontSize: 12.5 } })],
    ["unknown template", (d: Record<string, unknown>) => ({ ...d, design: { ...(d.design as object), template: "<script>" } })],
    ["unknown font", (d: Record<string, unknown>) => ({ ...d, design: { ...(d.design as object), fontFamily: "Comic Sans" } })],
    ["javascript: image URL", (d: Record<string, unknown>) => ({ ...d, images: { logoUrl: "javascript:alert(1)" } })],
    ["data: image URL", (d: Record<string, unknown>) => ({ ...d, images: { photoUrl: "data:image/png;base64,AAAA" } })],
    ["http image URL", (d: Record<string, unknown>) => ({ ...d, images: { photoUrl: "http://example.com/a.png" } })],
    ["wrong type", (d: Record<string, unknown>) => ({ ...d, details: { fullName: 42 } })],
    ["overlong field", (d: Record<string, unknown>) => ({ ...d, details: { fullName: "x".repeat(500) } })],
    ["nested object in string field", (d: Record<string, unknown>) => ({ ...d, social: { github: { $gt: "" } } })],
  ])("rejects %s", (_name, mutate) => {
    const result = parseSettings(JSON.stringify(mutate(base())));
    expect(result).toEqual({ ok: false, error: "invalid" });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("fills missing optional values with defaults", () => {
    const minimal = JSON.stringify({ format: SETTINGS_FORMAT, version: 1, details: { fullName: "A" }, social: {}, design: {} });
    const result = parseSettings(minimal);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.details.fullName).toBe("A");
      expect(result.data.details.email).toBe("");
      expect(result.data.design).toEqual(DEFAULT_DESIGN);
    }
  });
});
