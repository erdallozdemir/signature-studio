/**
 * Builds the srcdoc document for the sandboxed preview iframe.
 *
 * The signature HTML is the generator's escaped output — the same markup that
 * is exported. The wrapper adds a restrictive CSP, `<base target="_blank">`
 * (popups are blocked by the iframe sandbox, so links cannot navigate) and a
 * background color. The preview iframe has no `allow-scripts`.
 */
import { escapeHtml } from "../security/escape";

export type PreviewBackground = "light" | "dark";

export interface PreviewEmailText {
  greeting: string;
  body: string;
  closing: string;
}

const BACKGROUNDS: Record<PreviewBackground, { bg: string; text: string }> = {
  light: { bg: "#ffffff", text: "#222222" },
  dark: { bg: "#1f1f1f", text: "#e8e8e8" },
};

export const PREVIEW_CSP = "default-src 'none'; img-src https: blob: 'self'; style-src 'unsafe-inline'";

export function buildPreviewDocument(signatureHtml: string, background: PreviewBackground, email: PreviewEmailText | null): string {
  const colors = BACKGROUNDS[background];
  const body = email
    ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:${colors.text}">` +
      `<p style="margin:0 0 12px">${escapeHtml(email.greeting)}</p>` +
      `<p style="margin:0 0 12px">${escapeHtml(email.body)}</p>` +
      `<p style="margin:0 0 18px">${escapeHtml(email.closing)}</p></div>${signatureHtml}`
    : signatureHtml;
  return [
    "<!DOCTYPE html>",
    '<html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">`,
    '<base target="_blank">',
    `<style>html,body{margin:0;background:${colors.bg};color:${colors.text}}body{padding:${email ? "22px 24px 28px" : "28px 24px"};overflow-x:auto}a{cursor:default}</style>`,
    `</head><body>${body}</body></html>`,
  ].join("");
}
