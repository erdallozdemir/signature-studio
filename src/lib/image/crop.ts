/** Pure crop-rectangle geometry (natural image pixels). */
import type { CropRect } from "./process";

export type Corner = "nw" | "ne" | "sw" | "se";
export interface Size {
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const minSide = (image: Size) => Math.min(16, image.width, image.height);

export function moveCrop(start: CropRect, dx: number, dy: number, image: Size): CropRect {
  return {
    ...start,
    x: Math.round(clamp(start.x + dx, 0, image.width - start.width)),
    y: Math.round(clamp(start.y + dy, 0, image.height - start.height)),
  };
}

/** Resize by dragging `corner`; the opposite corner stays fixed. */
export function resizeCrop(start: CropRect, corner: Corner, dx: number, dy: number, image: Size, square: boolean): CropRect {
  const west = corner === "nw" || corner === "sw";
  const north = corner === "nw" || corner === "ne";
  const dirX = west ? -1 : 1;
  const dirY = north ? -1 : 1;
  const ax = west ? start.x + start.width : start.x;
  const ay = north ? start.y + start.height : start.y;
  const mx = clamp((west ? start.x : start.x + start.width) + dx, 0, image.width);
  const my = clamp((north ? start.y : start.y + start.height) + dy, 0, image.height);

  const min = minSide(image);
  const maxW = dirX > 0 ? image.width - ax : ax;
  const maxH = dirY > 0 ? image.height - ay : ay;
  let width = Math.max(min, (mx - ax) * dirX);
  let height = Math.max(min, (my - ay) * dirY);

  if (square) {
    const side = Math.min(Math.max(width, height), maxW, maxH);
    width = side;
    height = side;
  } else {
    width = Math.min(width, maxW);
    height = Math.min(height, maxH);
  }

  return {
    x: Math.round(dirX > 0 ? ax : ax - width),
    y: Math.round(dirY > 0 ? ay : ay - height),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/** Clamp an arbitrary rectangle into the image (used for imported/initial values). */
export function clampCrop(crop: CropRect, image: Size, square: boolean): CropRect {
  const min = minSide(image);
  let width = clamp(Math.round(crop.width), min, image.width);
  let height = clamp(Math.round(crop.height), min, image.height);
  if (square) width = height = Math.min(width, height);
  return {
    x: clamp(Math.round(crop.x), 0, image.width - width),
    y: clamp(Math.round(crop.y), 0, image.height - height),
    width,
    height,
  };
}
