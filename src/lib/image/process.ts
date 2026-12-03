/**
 * Browser-side image processing with the Canvas API.
 *
 * Every output image is re-encoded from raw pixels, which drops EXIF, GPS,
 * XMP, ICC text chunks and any other metadata of the source file.
 * Circular photos are produced as PNGs with transparent corners, so the
 * exported signature never depends on CSS border-radius.
 */
import { HEADER_SNIFF_BYTES, validateImageHeader, type ImageValidationError } from "./validate";

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LoadedImage {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  /** Release decoded pixel memory. */
  close: () => void;
}

export type LoadFileResult =
  | { ok: true; image: LoadedImage }
  | { ok: false; error: ImageValidationError | "decodeFailed" };

/** Validate a File by its bytes, then decode it. */
export async function loadImageFile(file: Blob): Promise<LoadFileResult> {
  const header = new Uint8Array(await file.slice(0, HEADER_SNIFF_BYTES).arrayBuffer());
  const check = validateImageHeader(file.size, header);
  if (!check.ok) return { ok: false, error: check.error };

  try {
    // Decode from a Blob typed by our own sniffing, not the file's claimed type.
    const typed = new Blob([file], { type: `image/${check.type}` });
    const bitmap = await createImageBitmap(typed, { imageOrientation: "from-image" });
    if (bitmap.width !== check.width && bitmap.width !== check.height) {
      // Dimensions disagree with the header (other than an EXIF rotation): treat as corrupt.
      bitmap.close();
      return { ok: false, error: "corrupt" };
    }
    return {
      ok: true,
      image: { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() },
    };
  } catch {
    return { ok: false, error: "decodeFailed" };
  }
}

export type LoadRemoteResult =
  | { ok: true; image: LoadedImage; editable: boolean }
  | { ok: false; error: "loadFailed" | "dimensionsTooLarge" | "dimensionsTooSmall" };

/**
 * Load a remote HTTPS image. It is first requested in CORS mode so it can be
 * edited when the host allows it; if that fails it is loaded again for
 * display only. CORS restrictions are never bypassed.
 */
export async function loadRemoteImage(url: string): Promise<LoadRemoteResult> {
  const attempt = (cors: boolean) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });

  let img = await attempt(true);
  let editable = Boolean(img && isCanvasReadable(img));
  if (!img) {
    img = await attempt(false);
    editable = false;
  }
  if (!img || img.naturalWidth === 0) return { ok: false, error: "loadFailed" };
  if (img.naturalWidth > 8000 || img.naturalHeight > 8000) return { ok: false, error: "dimensionsTooLarge" };
  if (img.naturalWidth < 16 || img.naturalHeight < 16) return { ok: false, error: "dimensionsTooSmall" };
  const element = img;
  return {
    ok: true,
    editable,
    image: { source: element, width: element.naturalWidth, height: element.naturalHeight, close: () => undefined },
  };
}

function isCanvasReadable(img: HTMLImageElement): boolean {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) return false;
  try {
    context.drawImage(img, 0, 0, 1, 1);
    context.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  } finally {
    releaseCanvas(canvas);
  }
}

/** Shrink a canvas to 0×0 so the browser can free its backing store. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

export function defaultCrop(image: { width: number; height: number }, square: boolean): CropRect {
  if (!square) return { x: 0, y: 0, width: image.width, height: image.height };
  const side = Math.min(image.width, image.height);
  return {
    x: Math.round((image.width - side) / 2),
    y: Math.round((image.height - side) / 2),
    width: side,
    height: side,
  };
}

export interface RenderOptions {
  /** Output size in pixels (already multiplied for 2x/retina). */
  width: number;
  height: number;
  circle: boolean;
  format: "png" | "jpeg";
  quality?: number;
}

/**
 * Draw the crop of `source` into a new canvas of the requested size and
 * encode it. Large downscales are done in halving steps for quality.
 */
export async function renderImage(source: CanvasImageSource, crop: CropRect, options: RenderOptions): Promise<Blob> {
  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(options.height));
  const temporaries: HTMLCanvasElement[] = [];

  // Step-down resampling.
  let current: CanvasImageSource = source;
  let cw = crop.width;
  let ch = crop.height;
  let sx = crop.x;
  let sy = crop.y;
  while (cw / 2 >= width * 1.0 && ch / 2 >= height * 1.0) {
    const step = document.createElement("canvas");
    step.width = Math.max(1, Math.round(cw / 2));
    step.height = Math.max(1, Math.round(ch / 2));
    const stepContext = step.getContext("2d");
    if (!stepContext) break;
    stepContext.imageSmoothingEnabled = true;
    stepContext.imageSmoothingQuality = "high";
    stepContext.drawImage(current, sx, sy, cw, ch, 0, 0, step.width, step.height);
    temporaries.push(step);
    current = step;
    cw = step.width;
    ch = step.height;
    sx = 0;
    sy = 0;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D context unavailable");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  if (options.format === "jpeg") {
    // JPEG has no alpha: flatten onto white.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }
  if (options.circle) {
    context.beginPath();
    context.arc(width / 2, height / 2, Math.min(width, height) / 2, 0, Math.PI * 2);
    context.closePath();
    context.clip();
  }
  context.drawImage(current, sx, sy, cw, ch, 0, 0, width, height);

  const type = options.format === "png" ? "image/png" : "image/jpeg";
  try {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, options.quality ?? 0.88));
    if (!blob) throw new Error("Image encoding failed");
    return blob;
  } finally {
    releaseCanvas(canvas);
    temporaries.forEach(releaseCanvas);
  }
}

export interface PixelAnalysis {
  hasTransparency: boolean;
  /** Mean relative luminance (0–1) of opaque pixels. */
  meanLuminance: number;
}

/** Sample pixels of the crop to detect transparency and overall darkness. */
export function analyzePixels(source: CanvasImageSource, crop: CropRect): PixelAnalysis | null {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  try {
    context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let transparent = 0;
    let opaque = 0;
    let luminance = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3]!;
      if (alpha < 250) transparent += 1;
      if (alpha > 128) {
        opaque += 1;
        luminance += (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!) / 255;
      }
    }
    return {
      hasTransparency: transparent > size * size * 0.02,
      meanLuminance: opaque ? luminance / opaque : 1,
    };
  } catch {
    return null; // Tainted canvas (remote image without CORS).
  } finally {
    releaseCanvas(canvas);
  }
}

/**
 * A dark logo on a transparent background disappears on dark mail themes.
 */
export function isDarkTransparentLogo(analysis: PixelAnalysis | null): boolean {
  return Boolean(analysis && analysis.hasTransparency && analysis.meanLuminance < 0.22);
}
