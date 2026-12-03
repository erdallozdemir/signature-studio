/**
 * Classic — a traditional, quiet layout. Image column on the left, a thin
 * accent rule, then a stacked text column with short letter labels.
 */
import type { RenderContext } from "../context";
import { el, text, type Html } from "../html";
import {
  contactLabel,
  contactValue,
  image,
  multiline,
  socialBlock,
  table,
  td,
  textRow,
  textStyle,
  tr,
  wrap,
} from "../parts";

export function renderClassic(ctx: RenderContext): Html {
  const { design } = ctx;
  const leftImage = ctx.photo ?? ctx.logo;
  const trailingLogo = ctx.photo && ctx.logo ? ctx.logo : null;

  const titleParts = [ctx.jobTitle, ctx.department].filter(Boolean).join(", ");

  const contactRows = ctx.contacts.map((item) =>
    tr([
      td([text(contactLabel(ctx, item, true))], textStyle(ctx, { color: ctx.accent, "font-weight": "bold", "padding-right": 8 }), { width: 14 }),
      td([contactValue(ctx, item)], textStyle(ctx)),
    ]),
  );

  const social = socialBlock(ctx);

  const textColumn = table(ctx, [
    textRow(ctx, ctx.name ? text(ctx.name) : null, { "font-size": design.nameSize, "font-weight": "bold" }),
    textRow(ctx, titleParts ? text(titleParts) : null, { color: ctx.muted }),
    textRow(ctx, ctx.company ? text(ctx.company) : null, { color: ctx.accent, "font-weight": "bold" }),
    contactRows.length > 0 ? tr([td([table(ctx, contactRows)], { "padding-top": 10 })]) : null,
    textRow(ctx, ctx.address ? multiline(ctx.address) : null, { color: ctx.muted, "padding-top": 6, "font-size": Math.max(11, design.fontSize - 1) }),
    social ? tr([td([social], { "padding-top": 10 })]) : null,
    trailingLogo ? tr([td([image(trailingLogo, ctx.logoHref)], { "padding-top": 12 })]) : null,
  ]);

  const hasImage = Boolean(leftImage);
  const ruleCell = td([textColumn], {
    "border-left": `2px solid ${ctx.accent}`,
    "padding-left": 14,
  });

  const mainRow = tr([
    hasImage && leftImage
      ? td([image(leftImage, leftImage === ctx.logo ? ctx.logoHref : null)], { "padding-right": 16 })
      : null,
    ruleCell,
  ]);

  const tagline = ctx.tagline
    ? tr([
        td([el("span", {}, { "font-style": "italic" }, [text(ctx.tagline)])], textStyle(ctx, { color: ctx.muted, "padding-top": 12 }), {
          colspan: hasImage ? 2 : undefined,
        }),
      ])
    : null;

  return wrap(ctx, table(ctx, [mainRow, tagline]));
}
