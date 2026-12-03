/**
 * A tiny, type-safe HTML builder for e-mail markup.
 *
 * `Html` is a branded string: the only ways to create one are `text()` (which
 * escapes) and `el()` (which escapes attributes and validates inline CSS).
 * Templates therefore cannot accidentally concatenate raw user input into the
 * output.
 */
import { escapeAttr, escapeHtml } from "../security/escape";

declare const htmlBrand: unique symbol;
export type Html = string & { readonly [htmlBrand]: true };

/** Tags allowed in exported signatures. No script, style, svg, iframe, etc. */
export type AllowedTag = "table" | "tbody" | "tr" | "td" | "a" | "img" | "span" | "br" | "strong";

/** Inline CSS properties allowed in exported signatures. */
const ALLOWED_CSS = new Set([
  "border-collapse",
  "border",
  "border-top",
  "border-bottom",
  "border-left",
  "border-right",
  "color",
  "background-color",
  "display",
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "height",
  "letter-spacing",
  "line-height",
  "margin",
  "max-width",
  "mso-line-height-rule",
  "mso-table-lspace",
  "mso-table-rspace",
  "outline",
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "text-decoration",
  "text-transform",
  "vertical-align",
  "white-space",
  "width",
  "-ms-interpolation-mode",
]);

/** Values may only contain conservative characters (no `;`, `{`, `<`, `(`, quotes other than '). */
const SAFE_CSS_VALUE = /^[#a-zA-Z0-9 .,%'\-]+$/;

export type Styles = Partial<Record<string, string | number | null | undefined | false>>;

export function css(styles: Styles): string {
  const parts: string[] = [];
  for (const [prop, raw] of Object.entries(styles)) {
    if (raw === null || raw === undefined || raw === false || raw === "") continue;
    if (!ALLOWED_CSS.has(prop)) throw new Error(`CSS property not allowed in signatures: ${prop}`);
    const value = typeof raw === "number" ? `${raw}px` : raw;
    if (!SAFE_CSS_VALUE.test(value)) throw new Error(`Unsafe CSS value for ${prop}: ${value}`);
    parts.push(`${prop}:${value}`);
  }
  return parts.join(";");
}

export type Attrs = Record<string, string | number | null | undefined | false>;

const ALLOWED_ATTRS = new Set([
  "role",
  "cellpadding",
  "cellspacing",
  "border",
  "width",
  "height",
  "align",
  "valign",
  "href",
  "src",
  "alt",
  "title",
  "target",
  "rel",
  "dir",
  "bgcolor",
  "colspan",
]);

const VOID_TAGS = new Set<AllowedTag>(["img", "br"]);

/** Escaped text node. */
export function text(value: string): Html {
  return escapeHtml(value) as Html;
}

/** Join several fragments. */
export function join(parts: readonly (Html | null | undefined | false)[], separator: Html | "" = ""): Html {
  return parts.filter((p): p is Html => Boolean(p)).join(separator) as Html;
}

/**
 * Build an element. URL attributes (`href`, `src`) must already be validated
 * by the caller; they are attribute-escaped here as a second line of defence
 * and re-checked against an allow-list of schemes.
 */
export function el(
  tag: AllowedTag,
  attrs: Attrs = {},
  styles: Styles | null = null,
  children: readonly (Html | null | undefined | false)[] = [],
): Html {
  let out = `<${tag}`;
  for (const [name, raw] of Object.entries(attrs)) {
    if (raw === null || raw === undefined || raw === false) continue;
    if (!ALLOWED_ATTRS.has(name)) throw new Error(`Attribute not allowed in signatures: ${name}`);
    const value = String(raw);
    if ((name === "href" || name === "src") && !isAllowedUrl(name, value)) {
      throw new Error(`Unsafe URL in ${name}`);
    }
    out += ` ${name}="${escapeAttr(value)}"`;
  }
  if (styles) {
    const style = css(styles);
    if (style) out += ` style="${escapeAttr(style)}"`;
  }
  if (VOID_TAGS.has(tag)) return `${out}>` as Html;
  return `${out}>${join(children)}</${tag}>` as Html;
}

function isAllowedUrl(name: "href" | "src", value: string): boolean {
  // Root-relative /icons/social/… is used only by the in-app preview.
  if (name === "src") return /^(https:\/\/|blob:|\/icons\/social\/[a-z]+\.png$)/i.test(value);
  return /^(https?:\/\/|mailto:|tel:\+)/i.test(value);
}
