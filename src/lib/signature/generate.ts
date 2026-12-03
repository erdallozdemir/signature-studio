/**
 * Signature generation engine.
 *
 *   generateSignature(input, options) → { html, text, charCount, warnings }
 *
 * Pure function: no DOM, no network, no globals. Templates render from a
 * validated context (see context.ts) using the escaping HTML builder.
 */
import { buildContext, type RenderContext } from "./context";
import type { Html } from "./html";
import { contactLabel } from "./parts";
import { renderClassic } from "./templates/classic";
import { renderCorporate } from "./templates/corporate";
import { renderMinimal } from "./templates/minimal";
import { renderModern } from "./templates/modern";
import type { GenerateOptions, GenerateResult, SignatureInput, TemplateId } from "./types";

/** Gmail rejects signatures longer than this many characters. */
export const GMAIL_SIGNATURE_LIMIT = 10_000;
/** Warn once the estimate passes this share of the limit. */
export const GMAIL_WARNING_RATIO = 0.85;

/** Position of an HTML length relative to Gmail's signature limit. */
export function gmailLimitStatus(charCount: number): "ok" | "near" | "over" {
  if (charCount > GMAIL_SIGNATURE_LIMIT) return "over";
  if (charCount > GMAIL_SIGNATURE_LIMIT * GMAIL_WARNING_RATIO) return "near";
  return "ok";
}

const TEMPLATES: Record<TemplateId, (ctx: RenderContext) => Html> = {
  classic: renderClassic,
  corporate: renderCorporate,
  minimal: renderMinimal,
  modern: renderModern,
};

export function generateSignature(input: SignatureInput, options: GenerateOptions): GenerateResult {
  const { ctx, warnings } = buildContext(input, options);
  const hasContent =
    ctx.name || ctx.jobTitle || ctx.company || ctx.department || ctx.contacts.length || ctx.socials.length ||
    ctx.address || ctx.tagline || ctx.disclaimer || ctx.logo || ctx.photo;

  const html = hasContent ? String(TEMPLATES[ctx.design.template](ctx)) : "";
  const text = renderPlainText(ctx);
  const charCount = html.length;

  if (options.client === "gmail") {
    const status = gmailLimitStatus(charCount);
    if (status === "over") warnings.push({ code: "gmailOverLimit" });
    else if (status === "near") warnings.push({ code: "gmailNearLimit" });
  }

  return { html, text, charCount, warnings };
}

/** Plain-text signature (also used as the text/plain clipboard flavour). */
export function renderPlainText(ctx: RenderContext): string {
  const lines: string[] = [];
  const push = (value: string) => {
    if (value) lines.push(value);
  };

  push(ctx.name);
  push([ctx.jobTitle, ctx.department].filter(Boolean).join(", "));
  push(ctx.company);
  for (const item of ctx.contacts) {
    const value = item.kind === "web" && item.href ? item.href : item.display;
    push(`${contactLabel(ctx, item, false)}: ${value}`);
  }
  if (ctx.address) lines.push(...ctx.address.split("\n"));
  for (const social of ctx.socials) push(`${social.name}: ${social.url}`);
  if (ctx.tagline) push(ctx.tagline);
  if (ctx.disclaimer) {
    if (lines.length) lines.push("");
    lines.push(...ctx.disclaimer.split("\n"));
  }
  return lines.join("\n");
}

/**
 * A complete HTML document for download (.htm/.html). Outlook's Signatures
 * folder and other clients that import a file expect a full document.
 */
export function wrapHtmlDocument(fragment: string, title: string): string {
  const safeTitle = title.replace(/[&<>"']/g, "") || "Email signature";
  return [
    "<!DOCTYPE html>",
    '<html lang="und">',
    "<head>",
    '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${safeTitle}</title>`,
    "</head>",
    '<body style="margin:0;padding:0">',
    fragment,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
