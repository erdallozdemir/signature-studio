/**
 * Pure, DOM-free image file checks.
 *
 * The file type is decided from the file's magic bytes — never from its name
 * or the browser-reported MIME type. Dimensions are read from the header so
 * oversized images are rejected *before* they are decoded.
 */

export type ImageType = "png" | "jpeg" | "webp";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMAGE_SIDE = 8000;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MIN_IMAGE_SIDE = 16;
/** Bytes needed to sniff type + dimensions (JPEG SOF can sit after large EXIF blocks). */
export const HEADER_SNIFF_BYTES = 512 * 1024;

export type ImageValidationError =
  | "empty"
  | "tooLarge"
  | "unsupportedType"
  | "svgNotAllowed"
  | "corrupt"
  | "dimensionsTooLarge"
  | "dimensionsTooSmall";

export type ImageValidationResult =
  | { ok: true; type: ImageType; width: number; height: number }
  | { ok: false; error: ImageValidationError };

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((value, index) => bytes[offset + index] === value);

const ascii = (bytes: Uint8Array, offset: number, length: number) =>
  String.fromCharCode(...bytes.subarray(offset, offset + length));

const u16be = (b: Uint8Array, o: number) => ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
const u16le = (b: Uint8Array, o: number) => ((b[o] ?? 0) + ((b[o + 1] ?? 0) << 8));
const u32be = (b: Uint8Array, o: number) => ((b[o] ?? 0) * 0x1000000 + ((b[o + 1] ?? 0) << 16) + ((b[o + 2] ?? 0) << 8) + (b[o + 3] ?? 0));
const u32le = (b: Uint8Array, o: number) => (b[o] ?? 0) + ((b[o + 1] ?? 0) << 8) + ((b[o + 2] ?? 0) << 16) + (b[o + 3] ?? 0) * 0x1000000;
const u24le = (b: Uint8Array, o: number) => (b[o] ?? 0) + ((b[o + 1] ?? 0) << 8) + ((b[o + 2] ?? 0) << 16);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (bytes.length >= 8 && startsWith(bytes, PNG_SIGNATURE)) return "png";
  if (bytes.length >= 3 && startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "webp";
  return null;
}

/** Detect SVG/XML content regardless of the file name. */
export function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, 1024))
    .replace(/^\uFEFF/, "")
    .trimStart()
    .toLowerCase();
  return head.startsWith("<?xml") || head.startsWith("<svg") || head.includes("<svg");
}

function pngDimensions(b: Uint8Array): { width: number; height: number } | null {
  // Signature (8) + IHDR length (4) + "IHDR" (4) + width (4) + height (4)
  if (b.length < 24 || ascii(b, 12, 4) !== "IHDR") return null;
  return { width: u32be(b, 16), height: u32be(b, 20) };
}

function jpegDimensions(b: Uint8Array): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 9 < b.length) {
    if (b[offset] !== 0xff) return null;
    const marker = b[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset += 1; // fill byte
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null; // EOI / start of scan before SOF
    if (marker >= 0xd0 && marker <= 0xd7) {
      offset += 2;
      continue;
    }
    const length = u16be(b, offset + 2);
    if (length < 2) return null;
    // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: u16be(b, offset + 5), width: u16be(b, offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

function webpDimensions(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 30) return null;
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 ") {
    // Lossy: frame tag (3) + start code 9d 01 2a + 14-bit dims.
    if (!startsWith(b, [0x9d, 0x01, 0x2a], 23)) return null;
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = u32le(b, 21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  }
  return null;
}


export function readImageDimensions(bytes: Uint8Array, type: ImageType): { width: number; height: number } | null {
  const dims = type === "png" ? pngDimensions(bytes) : type === "jpeg" ? jpegDimensions(bytes) : webpDimensions(bytes);
  if (!dims || dims.width <= 0 || dims.height <= 0) return null;
  return dims;
}

/**
 * Validate an uploaded image from its size and leading bytes. `header` should
 * contain at least the first HEADER_SNIFF_BYTES of the file (or all of it).
 */
export function validateImageHeader(size: number, header: Uint8Array): ImageValidationResult {
  if (size === 0 || header.length === 0) return { ok: false, error: "empty" };
  if (size > MAX_IMAGE_BYTES) return { ok: false, error: "tooLarge" };

  const type = detectImageType(header);
  if (!type) return { ok: false, error: looksLikeSvg(header) ? "svgNotAllowed" : "unsupportedType" };

  const dims = readImageDimensions(header, type);
  if (!dims) return { ok: false, error: "corrupt" };
  if (dims.width > MAX_IMAGE_SIDE || dims.height > MAX_IMAGE_SIDE || dims.width * dims.height > MAX_IMAGE_PIXELS) {
    return { ok: false, error: "dimensionsTooLarge" };
  }
  if (dims.width < MIN_IMAGE_SIDE || dims.height < MIN_IMAGE_SIDE) return { ok: false, error: "dimensionsTooSmall" };
  return { ok: true, type, ...dims };
}

/**
 * Report embedded metadata blocks (EXIF, XMP, text chunks). Used to verify
 * that re-encoded output images are clean.
 */
export function findMetadata(bytes: Uint8Array): string[] {
  const found = new Set<string>();
  const type = detectImageType(bytes);
  if (type === "jpeg") {
    let offset = 2;
    while (offset + 4 < bytes.length && bytes[offset] === 0xff) {
      const marker = bytes[offset + 1] ?? 0;
      if (marker === 0xda || marker === 0xd9) break;
      const length = u16be(bytes, offset + 2);
      if (marker === 0xe1) {
        const id = ascii(bytes, offset + 4, 4);
        found.add(id === "Exif" ? "exif" : "xmp");
      }
      if (marker === 0xed) found.add("iptc");
      if (marker === 0xfe) found.add("comment");
      offset += 2 + length;
    }
  } else if (type === "png") {
    let offset = 8;
    while (offset + 8 <= bytes.length) {
      const length = u32be(bytes, offset);
      const name = ascii(bytes, offset + 4, 4);
      if (name === "eXIf") found.add("exif");
      if (name === "tEXt" || name === "iTXt" || name === "zTXt") found.add("text");
      if (name === "IEND") break;
      offset += 12 + length;
    }
  } else if (type === "webp") {
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const name = ascii(bytes, offset, 4);
      const length = u32le(bytes, offset + 4);
      if (name === "EXIF") found.add("exif");
      if (name === "XMP ") found.add("xmp");
      offset += 8 + length + (length % 2);
    }
  }
  return [...found];
}
