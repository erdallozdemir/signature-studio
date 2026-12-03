/**
 * Corporate — the company identity leads. Logo (or the company name set as a
 * wordmark) on top, a heavy accent rule, then identity and contact columns.
 */
import type { RenderContext } from "../context";
import { el, text, type Html } from "../html";
import {
  contactLabel,
  contactValue,
  image,
  inlineList,
  multiline,
  socialBlock,
  table,
  td,
  textRow,
  textStyle,
  tr,
  wrap,
} from "../parts";

export function renderCorporate(ctx: RenderContext): Html {
  const { design } = ctx;
  const small = Math.max(11, design.fontSize - 1);

  // Header: the logo, or the company name as a wordmark when there is no logo.
  let header: Html | null = null;
  if (ctx.logo) {
    header = tr([td([image(ctx.logo, ctx.logoHref)], { "padding-bottom": 12 })]);
  } else if (ctx.company) {
    header = textRow(ctx, text(ctx.company), {
      color: ctx.accent,
      "font-size": design.nameSize - 2,
      "font-weight": "bold",
      "letter-spacing": "1px",
      "padding-bottom": 10,
    });
  }

  const identity = table(ctx, [
    textRow(ctx, ctx.name ? text(ctx.name) : null, { "font-size": design.nameSize, "font-weight": "bold" }),
    textRow(ctx, ctx.jobTitle ? text(ctx.jobTitle) : null),
    textRow(ctx, ctx.department ? text(ctx.department) : null, { color: ctx.muted }),
    ctx.logo && ctx.company
      ? textRow(ctx, text(ctx.company), {
          color: ctx.accent,
          "font-size": small,
          "font-weight": "bold",
          "letter-spacing": "1px",
          "padding-top": 4,
        })
      : null,
  ]);

  const contactRows = ctx.contacts.map((item) =>
    tr([
      td([text(contactLabel(ctx, item, false))], textStyle(ctx, { color: ctx.muted, "font-size": small, "padding-right": 10 })),
      td([contactValue(ctx, item)], textStyle(ctx)),
    ]),
  );

  const columns = tr([
    ctx.photo ? td([image(ctx.photo)], { "padding-right": 14 }) : null,
    td([identity], { "padding-right": contactRows.length > 0 ? 20 : 0 }),
    contactRows.length > 0
      ? td([table(ctx, contactRows)], { "border-left": `1px solid ${ctx.rule}`, "padding-left": 16 })
      : null,
  ]);

  const body = tr([td([table(ctx, [columns])], { "border-top": `3px solid ${ctx.accent}`, "padding-top": 12 })]);

  const footerItems = [
    ctx.address ? multiline(ctx.address) : null,
    ctx.tagline ? el("span", {}, { "font-style": "italic" }, [text(ctx.tagline)]) : null,
  ].filter((x): x is Html => Boolean(x));
  const footer = footerItems.length
    ? textRow(ctx, inlineList(ctx, footerItems), { color: ctx.muted, "font-size": small, "padding-top": 10 })
    : null;

  const social = socialBlock(ctx);
  const socialRow = social ? tr([td([social], { "padding-top": 10 })]) : null;

  return wrap(ctx, table(ctx, [header, body, footer, socialRow]));
}
