"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { format, usePreferences } from "@/i18n";
import { clampCrop, moveCrop, resizeCrop, type Corner } from "@/lib/image/crop";
import { defaultCrop, type CropRect } from "@/lib/image/process";
import { Button, Dialog } from "../ui";

interface Props {
  src: string;
  natural: { width: number; height: number };
  initial: CropRect;
  square: boolean;
  onCancel: () => void;
  onApply: (crop: CropRect) => void;
}

type Drag = { mode: "move" | Corner; startX: number; startY: number; start: CropRect };

const CORNERS: { corner: Corner; className: string }[] = [
  { corner: "nw", className: "-left-1.5 -top-1.5 cursor-nwse-resize" },
  { corner: "ne", className: "-right-1.5 -top-1.5 cursor-nesw-resize" },
  { corner: "sw", className: "-bottom-1.5 -left-1.5 cursor-nesw-resize" },
  { corner: "se", className: "-bottom-1.5 -right-1.5 cursor-nwse-resize" },
];

export function Cropper({ src, natural, initial, square, onCancel, onApply }: Props) {
  const { t } = usePreferences();
  const [crop, setCrop] = useState<CropRect>(() => clampCrop(initial, natural, square));
  const [scale, setScale] = useState(0);
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    const update = () => setScale(img.clientWidth / natural.width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(img);
    return () => observer.disconnect();
  }, [natural.width]);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    event.preventDefault();
    const corner = (event.target as HTMLElement).dataset.corner as Corner | undefined;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { mode: corner ?? "move", startX: event.clientX, startY: event.clientY, start: crop };
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const state = drag.current;
    if (!state || scale === 0) return;
    const dx = (event.clientX - state.startX) / scale;
    const dy = (event.clientY - state.startY) / scale;
    setCrop(
      state.mode === "move"
        ? moveCrop(state.start, dx, dy, natural)
        : resizeCrop(state.start, state.mode, dx, dy, natural, square),
    );
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = Math.max(1, Math.round(Math.min(natural.width, natural.height) / 100)) * (event.altKey ? 1 : 4);
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = delta[event.key];
    if (!d) return;
    event.preventDefault();
    setCrop((current) =>
      event.shiftKey ? resizeCrop(current, "se", d[0], d[1], natural, square) : moveCrop(current, d[0], d[1], natural),
    );
  };

  const box = {
    left: crop.x * scale,
    top: crop.y * scale,
    width: crop.width * scale,
    height: crop.height * scale,
  };

  return (
    <Dialog
      open
      onClose={onCancel}
      title={t.cropper.title}
      closeLabel={t.cropper.cancel}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={() => setCrop(defaultCrop(natural, square))}>
            {t.cropper.reset}
          </Button>
          <Button onClick={onCancel}>{t.cropper.cancel}</Button>
          <Button variant="primary" onClick={() => onApply(crop)} data-testid="crop-apply">
            {t.cropper.apply}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-[13.5px] leading-snug text-ink-3">{t.cropper.instructions}</p>
      <div className="flex justify-center rounded-md bg-sunken p-3">
        <div className="relative inline-block touch-none select-none overflow-hidden" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the user's own image */}
          <img
            ref={imgRef}
            src={src}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            crossOrigin={src.startsWith("https:") ? "anonymous" : undefined}
            className="block max-h-[52dvh] max-w-full"
            onLoad={() => imgRef.current && setScale(imgRef.current.clientWidth / natural.width)}
          />
          {scale > 0 ? (
            <div
              role="group"
              tabIndex={0}
              aria-label={`${t.cropper.frame}. ${t.cropper.instructions}`}
              aria-describedby="crop-size"
              data-testid="crop-frame"
              onKeyDown={onKeyDown}
              onPointerDown={onPointerDown}
              className={`absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0/0.55)] outline-offset-4 ${square ? "rounded-none" : ""}`}
              style={box}
            >
              {square ? <span className="pointer-events-none absolute inset-0 rounded-full border border-white/70" /> : null}
              <span className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-white/35" />
              <span className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-white/35" />
              <span className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-white/35" />
              <span className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-white/35" />
              {CORNERS.map(({ corner, className }) => (
                <span
                  key={corner}
                  aria-hidden="true"
                  data-corner={corner}
                  className={`absolute size-4 rounded-sm border-2 border-white bg-accent ${className}`}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <p id="crop-size" className="mt-2 text-center text-[13px] tabular-nums text-ink-3" aria-live="polite">
        {format(t.cropper.zoomHint, { width: crop.width, height: crop.height })}
      </p>
    </Dialog>
  );
}
