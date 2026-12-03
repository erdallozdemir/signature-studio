"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  analyzePixels,
  defaultCrop,
  isDarkTransparentLogo,
  loadImageFile,
  loadRemoteImage,
  renderImage,
  type CropRect,
  type LoadedImage,
} from "@/lib/image/process";
import { normalizeImageUrl } from "@/lib/security/url";
import type { SignatureImage } from "@/lib/signature/types";

export type ImageRole = "logo" | "photo";

export type ImageErrorKey =
  | "empty"
  | "tooLarge"
  | "unsupportedType"
  | "svgNotAllowed"
  | "corrupt"
  | "decodeFailed"
  | "dimensionsTooLarge"
  | "dimensionsTooSmall"
  | "loadFailed"
  | "processFailed";

export interface ProcessedImage {
  url: string;
  blob: Blob;
  width: number;
  height: number;
  format: "png" | "jpeg";
  /** Whether it was rendered as a circle. */
  circle: boolean;
}

export interface ImageAssetState {
  status: "empty" | "loading" | "ready";
  kind: "local" | "remote" | null;
  /** Object URL (local) or https URL (remote) of the *source* image, for the cropper. */
  sourceUrl: string | null;
  remoteUrl: string | null;
  editable: boolean;
  natural: { width: number; height: number } | null;
  crop: CropRect | null;
  processed: ProcessedImage | null;
  processing: boolean;
  darkOnTransparent: boolean;
  error: ImageErrorKey | null;
}

const EMPTY: ImageAssetState = {
  status: "empty",
  kind: null,
  sourceUrl: null,
  remoteUrl: null,
  editable: false,
  natural: null,
  crop: null,
  processed: null,
  processing: false,
  darkOnTransparent: false,
  error: null,
};

interface Options {
  /** Display width in CSS px; output is rendered at 2×. */
  displayWidth: number;
  /** Photo: cut into a circle with transparent corners. */
  circle: boolean;
}

export function useImageAsset(role: ImageRole, { displayWidth, circle }: Options) {
  const [state, setState] = useState<ImageAssetState>(EMPTY);
  const sourceRef = useRef<LoadedImage | null>(null);
  const objectUrls = useRef(new Set<string>());
  const generation = useRef(0);

  const track = (url: string) => {
    objectUrls.current.add(url);
    return url;
  };
  const revoke = (url: string | null | undefined) => {
    if (url && objectUrls.current.has(url)) {
      URL.revokeObjectURL(url);
      objectUrls.current.delete(url);
    }
  };

  const releaseSource = useCallback(() => {
    sourceRef.current?.close();
    sourceRef.current = null;
  }, []);

  // Release everything on unmount.
  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      sourceRef.current?.close();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const remove = useCallback(() => {
    generation.current += 1;
    releaseSource();
    for (const url of objectUrls.current) URL.revokeObjectURL(url);
    objectUrls.current.clear();
    setState(EMPTY);
  }, [releaseSource]);

  const loadFile = useCallback(
    async (file: File) => {
      const token = ++generation.current;
      setState((s) => ({ ...s, status: s.status === "ready" ? "ready" : "loading", error: null, processing: true }));
      const result = await loadImageFile(file);
      if (token !== generation.current) {
        if (result.ok) result.image.close();
        return;
      }
      if (!result.ok) {
        setState((s) => ({ ...s, status: s.kind ? "ready" : "empty", processing: false, error: result.error }));
        return;
      }
      releaseSource();
      for (const url of objectUrls.current) URL.revokeObjectURL(url);
      objectUrls.current.clear();
      sourceRef.current = result.image;
      const natural = { width: result.image.width, height: result.image.height };
      setState({
        ...EMPTY,
        status: "ready",
        kind: "local",
        editable: true,
        sourceUrl: track(URL.createObjectURL(file)),
        natural,
        crop: defaultCrop(natural, role === "photo"),
        processing: true,
      });
    },
    [releaseSource, role],
  );

  const loadUrl = useCallback(
    async (input: string): Promise<boolean> => {
      const checked = normalizeImageUrl(input);
      if (!checked.ok) return false;
      const token = ++generation.current;
      setState((s) => ({ ...s, status: s.status === "ready" ? "ready" : "loading", error: null }));
      const result = await loadRemoteImage(checked.url);
      if (token !== generation.current) return true;
      if (!result.ok) {
        setState((s) => ({ ...s, status: s.kind ? "ready" : "empty", error: result.error }));
        return true;
      }
      releaseSource();
      for (const url of objectUrls.current) URL.revokeObjectURL(url);
      objectUrls.current.clear();
      sourceRef.current = result.image;
      const natural = { width: result.image.width, height: result.image.height };
      const analysis = result.editable && role === "logo" ? analyzePixels(result.image.source, defaultCrop(natural, false)) : null;
      setState({
        ...EMPTY,
        status: "ready",
        kind: "remote",
        remoteUrl: checked.url,
        sourceUrl: checked.url,
        editable: result.editable,
        natural,
        crop: defaultCrop(natural, false),
        darkOnTransparent: isDarkTransparentLogo(analysis),
      });
      return true;
    },
    [releaseSource, role],
  );

  /** Turn a CORS-enabled remote image into an editable local copy. */
  const convertToLocal = useCallback(() => {
    setState((s) => {
      if (s.kind !== "remote" || !s.editable || !s.natural) return s;
      return { ...s, kind: "local", remoteUrl: null, crop: defaultCrop(s.natural, role === "photo"), processing: true };
    });
  }, [role]);

  const setCrop = useCallback((crop: CropRect) => {
    setState((s) => ({ ...s, crop, processing: s.kind === "local" }));
  }, []);

  const clearError = useCallback(() => setState((s) => ({ ...s, error: null })), []);

  // Re-render the optimized output whenever crop, size or shape changes (local images only).
  const { kind, crop } = state;
  useEffect(() => {
    if (kind !== "local" || !crop || !sourceRef.current) return;
    const source = sourceRef.current;
    const token = generation.current;
    // Set by cleanup: a newer crop/size/shape supersedes this render even if it is already running.
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const outWidth = Math.round(displayWidth * 2);
      const outHeight = Math.max(1, Math.round(outWidth * (crop.height / crop.width)));
      const isCircle = role === "photo" && circle;
      const analysis = analyzePixels(source.source, crop);
      const format: "png" | "jpeg" =
        role === "logo" || isCircle || analysis?.hasTransparency ? "png" : "jpeg";
      try {
        const blob = await renderImage(source.source, crop, {
          width: outWidth,
          height: outHeight,
          circle: isCircle,
          format,
          quality: 0.88,
        });
        if (cancelled || token !== generation.current) return;
        const url = track(URL.createObjectURL(blob));
        setState((s) => {
          revoke(s.processed?.url);
          return {
            ...s,
            processing: false,
            processed: { url, blob, width: outWidth, height: outHeight, format, circle: isCircle },
            darkOnTransparent: role === "logo" && isDarkTransparentLogo(analysis),
          };
        });
      } catch {
        if (!cancelled && token === generation.current) setState((s) => ({ ...s, processing: false, error: "processFailed" }));
      }
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [kind, crop, displayWidth, circle, role]);

  const signatureImage: SignatureImage | null = useMemo(() => {
    if (state.kind === "remote" && state.remoteUrl && state.natural) {
      return { src: state.remoteUrl, aspect: state.natural.width / state.natural.height, kind: "remote" };
    }
    if (state.kind === "local" && state.processed) {
      return {
        src: state.processed.url,
        aspect: state.processed.width / state.processed.height,
        kind: "local",
        shaped: state.processed.circle,
      };
    }
    return null;
  }, [state.kind, state.remoteUrl, state.natural, state.processed]);

  // The output is stale until the debounced re-render for a new size or shape finishes.
  const expectedWidth = Math.round(displayWidth * 2);
  const expectedCircle = role === "photo" && circle;
  const stale = state.kind === "local" && state.processed !== null && (state.processed.width !== expectedWidth || state.processed.circle !== expectedCircle);
  const exposed = useMemo(() => (stale && !state.processing ? { ...state, processing: true } : state), [state, stale]);

  return { state: exposed, loadFile, loadUrl, remove, setCrop, convertToLocal, clearError, signatureImage };
}

export type ImageAsset = ReturnType<typeof useImageAsset>;
