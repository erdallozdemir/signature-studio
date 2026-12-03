import { describe, expect, it } from "vitest";
import { clampCrop, moveCrop, resizeCrop } from "@/lib/image/crop";
import { defaultCrop, isDarkTransparentLogo } from "@/lib/image/process";
import {
  detectImageType,
  findMetadata,
  looksLikeSvg,
  MAX_IMAGE_BYTES,
  readImageDimensions,
  validateImageHeader,
} from "@/lib/image/validate";

const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const be16 = (n: number) => [(n >> 8) & 255, n & 255];
const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

function png(width: number, height: number, extraChunks: number[][] = []) {
  const ihdr = [...be32(13), ...ascii("IHDR"), ...be32(width), ...be32(height), 8, 6, 0, 0, 0, 0, 0, 0, 0];
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...ihdr, ...extraChunks.flat(), ...be32(0), ...ascii("IEND"), 0, 0, 0, 0]);
}

function pngChunk(name: string, data: number[]) {
  return [...be32(data.length), ...ascii(name), ...data, 0, 0, 0, 0];
}

function jpeg(width: number, height: number, { exif = false } = {}) {
  const app1 = exif ? [0xff, 0xe1, ...be16(2 + 14), ...ascii("Exif"), 0, 0, ...ascii("MM"), 0, 42, 0, 0, 0, 8] : [];
  const app0 = [0xff, 0xe0, ...be16(16), ...ascii("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sof = [0xff, 0xc0, ...be16(17), 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return new Uint8Array([0xff, 0xd8, ...app0, ...app1, ...sof, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

function webpVp8x(width: number, height: number, chunks: number[][] = []) {
  const body = [...ascii("VP8X"), ...le32(10), 0, 0, 0, 0, ...le24(width - 1), ...le24(height - 1), ...chunks.flat()];
  return new Uint8Array([...ascii("RIFF"), ...le32(body.length + 4), ...ascii("WEBP"), ...body]);
}

function webpVp8l(width: number, height: number) {
  const bits = (width - 1) | ((height - 1) << 14);
  const body = [...ascii("VP8L"), ...le32(5), 0x2f, ...le32(bits), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  return new Uint8Array([...ascii("RIFF"), ...le32(body.length + 4), ...ascii("WEBP"), ...body]);
}

function webpVp8(width: number, height: number) {
  const body = [...ascii("VP8 "), ...le32(10), 0, 0, 0, 0x9d, 0x01, 0x2a, width & 255, (width >> 8) & 0x3f, height & 255, (height >> 8) & 0x3f];
  return new Uint8Array([...ascii("RIFF"), ...le32(body.length + 4), ...ascii("WEBP"), ...body]);
}

describe("image type detection uses magic bytes", () => {
  it("detects PNG, JPEG and WebP", () => {
    expect(detectImageType(png(10, 10))).toBe("png");
    expect(detectImageType(jpeg(10, 10))).toBe("jpeg");
    expect(detectImageType(webpVp8x(10, 10))).toBe("webp");
  });

  it("ignores names/extensions: random bytes are rejected", () => {
    expect(detectImageType(new Uint8Array(ascii("GIF89a......")))).toBeNull();
    expect(detectImageType(new Uint8Array(ascii("<html><script>")))).toBeNull();
    expect(detectImageType(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBeNull(); // ZIP
  });

  it("identifies SVG content so it can be refused explicitly", () => {
    expect(looksLikeSvg(new Uint8Array(ascii('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg">')))).toBe(true);
    expect(looksLikeSvg(new Uint8Array(ascii("  <svg onload=alert(1)>")))).toBe(true);
    expect(validateImageHeader(30, new Uint8Array(ascii("<svg onload=alert(1)></svg>")))).toEqual({ ok: false, error: "svgNotAllowed" });
  });
});

describe("dimensions are read from the header before decoding", () => {
  it.each([
    ["png", png(640, 480)],
    ["jpeg", jpeg(640, 480)],
    ["jpeg with EXIF before SOF", jpeg(640, 480, { exif: true })],
    ["webp VP8X", webpVp8x(640, 480)],
    ["webp VP8L", webpVp8l(640, 480)],
    ["webp VP8", webpVp8(640, 480)],
  ])("%s", (_name, bytes) => {
    const type = detectImageType(bytes)!;
    expect(readImageDimensions(bytes, type)).toEqual({ width: 640, height: 480 });
    expect(validateImageHeader(bytes.length, bytes)).toEqual({ ok: true, type, width: 640, height: 480 });
  });

  it("rejects decompression bombs by pixel size", () => {
    expect(validateImageHeader(1000, png(20000, 20000))).toEqual({ ok: false, error: "dimensionsTooLarge" });
    expect(validateImageHeader(1000, png(8000, 6000))).toEqual({ ok: false, error: "dimensionsTooLarge" }); // 48 MP
    expect(validateImageHeader(1000, webpVp8x(16383, 16383))).toEqual({ ok: false, error: "dimensionsTooLarge" });
  });

  it("rejects tiny, empty, oversized and corrupt files", () => {
    expect(validateImageHeader(100, png(8, 8))).toEqual({ ok: false, error: "dimensionsTooSmall" });
    expect(validateImageHeader(0, new Uint8Array())).toEqual({ ok: false, error: "empty" });
    expect(validateImageHeader(MAX_IMAGE_BYTES + 1, png(100, 100))).toEqual({ ok: false, error: "tooLarge" });
    const truncated = png(100, 100).slice(0, 14);
    expect(validateImageHeader(truncated.length, truncated)).toEqual({ ok: false, error: "corrupt" });
    expect(validateImageHeader(10, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toEqual({ ok: false, error: "corrupt" });
    expect(validateImageHeader(10, png(0, 100))).toEqual({ ok: false, error: "corrupt" });
  });
});

describe("metadata detection", () => {
  it("finds EXIF in JPEG", () => {
    expect(findMetadata(jpeg(10, 10, { exif: true }))).toContain("exif");
    expect(findMetadata(jpeg(10, 10))).toEqual([]);
  });
  it("finds text and eXIf chunks in PNG", () => {
    const tagged = png(10, 10, [pngChunk("tEXt", ascii("Author\0me")), pngChunk("eXIf", ascii("MM\0*"))]);
    expect(findMetadata(tagged).sort()).toEqual(["exif", "text"]);
    expect(findMetadata(png(10, 10))).toEqual([]);
  });
  it("finds EXIF/XMP chunks in WebP", () => {
    const exifChunk = [...ascii("EXIF"), ...le32(4), ...ascii("MM\0*")];
    const xmpChunk = [...ascii("XMP "), ...le32(2), 0, 0];
    expect(findMetadata(webpVp8x(10, 10, [exifChunk, xmpChunk])).sort()).toEqual(["exif", "xmp"]);
  });
});

describe("crop geometry", () => {
  const image = { width: 1000, height: 600 };

  it("default crop is a centered square for photos and full frame for logos", () => {
    expect(defaultCrop(image, true)).toEqual({ x: 200, y: 0, width: 600, height: 600 });
    expect(defaultCrop(image, false)).toEqual({ x: 0, y: 0, width: 1000, height: 600 });
  });

  it("moving stays inside the image", () => {
    const start = { x: 100, y: 100, width: 300, height: 300 };
    expect(moveCrop(start, -500, -500, image)).toMatchObject({ x: 0, y: 0 });
    expect(moveCrop(start, 5000, 5000, image)).toMatchObject({ x: 700, y: 300 });
  });

  it("square resize keeps 1:1 and stays in bounds", () => {
    const result = resizeCrop({ x: 100, y: 100, width: 200, height: 200 }, "se", 900, 50, image, true);
    expect(result.width).toBe(result.height);
    expect(result.x + result.width).toBeLessThanOrEqual(image.width);
    expect(result.y + result.height).toBeLessThanOrEqual(image.height);
  });

  it("free resize from the north-west corner keeps the opposite corner fixed", () => {
    const result = resizeCrop({ x: 100, y: 100, width: 200, height: 200 }, "nw", -50, 20, image, false);
    expect(result).toEqual({ x: 50, y: 120, width: 250, height: 180 });
  });

  it("enforces a minimum size", () => {
    const result = resizeCrop({ x: 100, y: 100, width: 200, height: 200 }, "se", -1000, -1000, image, false);
    expect(result.width).toBe(16);
    expect(result.height).toBe(16);
  });

  it("clamps imported/invalid rectangles", () => {
    expect(clampCrop({ x: -10, y: 900, width: 5000, height: 50 }, image, false)).toEqual({ x: 0, y: 550, width: 1000, height: 50 });
  });
});

describe("dark logo heuristic", () => {
  it("warns for dark logos on transparent backgrounds only", () => {
    expect(isDarkTransparentLogo({ hasTransparency: true, meanLuminance: 0.1 })).toBe(true);
    expect(isDarkTransparentLogo({ hasTransparency: false, meanLuminance: 0.1 })).toBe(false);
    expect(isDarkTransparentLogo({ hasTransparency: true, meanLuminance: 0.8 })).toBe(false);
    expect(isDarkTransparentLogo(null)).toBe(false);
  });
});
