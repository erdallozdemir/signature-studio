/**
 * Shared rendering primitives used by all templates. Everything is
 * table-based with inline CSS; spacing is applied via td padding.
 */
import type { ContactItem, ImageItem, RenderContext } from "./context";
import { el, join, text, type Html, type Styles } from "./html";

export const lineHeight = (size: number) => Math.round(size * 1.45);

/** Base text styles for a td. Outlook gets an exact line-height rule. */
export function textStyle(ctx: RenderContext, extra: Styles = {}): Styles {
  const size = typeof extra["font-size"] === "number" ? extra["font-size"] : ctx.design.fontSize;
  return {
    "font-family": ctx.font,
    "font-size": size,
    "line-height": lineHeight(size),
    color: ctx.text,
    ...(ctx.client === "outlook" ? { "mso-line-height-rule": "exactly" } : {}),
    ...extra,
  };
}

/** Layout table with presentation role. */
export function table(ctx: RenderContext, rows: (Html | null | false)[], styles: Styles = {}, width?: number): Html {
  return el(
    "table",
    { role: "presentation", cellpadding: 0, cellspacing: 0, border: 0, width: ctx.client === "outlook" ? width : undefined },
    {
      "border-collapse": "collapse",
      ...(ctx.client === "outlook" ? { "mso-table-lspace": "0pt", "mso-table-rspace": "0pt" } : {}),
      ...styles,
    },
    [el("tbody", {}, null, rows)],
  );
}

export const tr = (cells: (Html | null | false)[]) => el("tr", {}, null, cells);

export function td(content: (Html | null | false)[], styles: Styles = {}, attrs: Record<string, string | number | undefined> = {}): Html {
  return el("td", { valign: "top", ...attrs }, styles, content);
}

/** A full-width row containing a single text cell. */
export function textRow(ctx: RenderContext, content: Html | null, extra: Styles = {}): Html | null {
  if (!content) return null;
  return tr([td([content], textStyle(ctx, extra))]);
}

export function link(href: string, label: Html, color: string, extra: Styles = {}): Html {
  return el("a", { href }, { color, "text-decoration": "none", ...extra }, [label]);
}

export function span(content: Html, styles: Styles): Html {
  return el("span", {}, styles, [content]);
}

export function image(img: ImageItem, href?: string | null): Html {
  const tag = el(
    "img",
    { src: img.src, width: img.width, height: img.height, alt: img.alt, border: 0 },
    { display: "block", border: 0, outline: "none", width: img.width, height: img.height },
  );
  return href ? el("a", { href }, { "text-decoration": "none" }, [tag]) : tag;
}

/** A contact value, linked when it has a safe href. */
export function contactValue(ctx: RenderContext, item: ContactItem, color = ctx.text): Html {
  const label = text(item.display);
  const nowrap: Styles = { "white-space": "nowrap" };
  return item.href ? link(item.href, label, color, nowrap) : span(label, { color, ...nowrap });
}

export function contactLabel(ctx: RenderContext, item: ContactItem, short: boolean): string {
  const l = ctx.labels;
  switch (item.kind) {
    case "phone":
      return short ? l.phoneShort : l.phone;
    case "mobile":
      return short ? l.mobileShort : l.mobile;
    case "email":
      return short ? l.emailShort : l.email;
    case "web":
      return short ? l.webShort : l.web;
  }
}

/** Multi-line text (address, disclaimer): lines separated by <br>. */
export function multiline(value: string): Html {
  return join(value.split("\n").map((line) => text(line)), el("br"));
}

/** Inline list joined by a muted middle dot. */
export function inlineList(ctx: RenderContext, items: Html[]): Html | null {
  if (items.length === 0) return null;
  return join(items, span(text("\u00A0\u00A0·\u00A0\u00A0"), { color: ctx.muted }));
}

/**
 * Social links. With an icon host configured, each platform is an image link
 * (2x PNG with alt text). Without one, readable text links are rendered so
 * the signature still works everywhere.
 */
export function socialBlock(ctx: RenderContext, options: { forceText?: boolean; color?: string } = {}): Html | null {
  if (ctx.socials.length === 0) return null;
  const color = options.color ?? ctx.accent;
  if (!ctx.iconBaseUrl || options.forceText) {
    const items = ctx.socials.map((s) => link(s.url, text(s.name), color, { "font-weight": "bold" }));
    return table(ctx, [tr([td([inlineList(ctx, items)], textStyle(ctx, { "font-size": Math.max(11, ctx.design.fontSize - 1) }))])]);
  }
  const size = ctx.design.iconSize;
  const cells = ctx.socials.map((s, index) =>
    td(
      [image({ src: `${ctx.iconBaseUrl}/${s.id}.png`, width: size, height: size, alt: s.name }, s.url)],
      { "padding-right": index === ctx.socials.length - 1 ? 0 : Math.round(size * 0.35) },
    ),
  );
  return table(ctx, [tr(cells)]);
}

export function disclaimerBlock(ctx: RenderContext): Html | null {
  if (!ctx.disclaimer) return null;
  const size = Math.max(10, ctx.design.fontSize - 3);
  return table(
    ctx,
    [tr([td([multiline(ctx.disclaimer)], textStyle(ctx, { "font-size": size, color: ctx.muted, "padding-top": 14, "max-width": "560px" }))])],
    {},
    560,
  );
}

/** Wrap the main signature table and the optional disclaimer. */
export function wrap(ctx: RenderContext, main: Html): Html {
  const disclaimer = disclaimerBlock(ctx);
  if (!disclaimer) return main;
  return table(ctx, [tr([td([main])]), tr([td([disclaimer])])]);
}
