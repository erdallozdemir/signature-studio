/**
 * Modern — photo-led with color accents: accent-colored name, spaced
 * letter-spaced title (kept exactly as typed), a short accent bar, labelled contacts and an icon row.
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

export function renderModern(ctx: RenderContext): Html {
  const { design } = ctx;
  const tiny = Math.max(10, design.fontSize - 3);
  const leadImage = ctx.photo ?? ctx.logo;
  const trailingLogo = ctx.photo && ctx.logo ? ctx.logo : null;
  // Only the app's own labels are capitalised — they are written in a known language.
  // User text (title, company) is never case-transformed: casing rules depend on its language.
  const upper = (value: string) => value.toLocaleUpperCase(ctx.locale);

  const accentBar = tr([
    td(
      [
        table(ctx, [
          tr([
            td([text("\u00A0")], {
              "background-color": ctx.accent,
              "font-size": "1px",
              "line-height": "3px",
              height: 3,
              width: 36,
            }, { width: 36, height: 3, bgcolor: ctx.accent }),
          ]),
        ]),
      ],
      { "padding-top": 10, "padding-bottom": 10 },
    ),
  ]);

  const contactRows = ctx.contacts.map((item) =>
    tr([
      td([text(upper(contactLabel(ctx, item, false)))], textStyle(ctx, {
        "font-size": tiny,
        "font-weight": "bold",
        "letter-spacing": "1px",
        color: ctx.accent,
        "padding-right": 10,
        "vertical-align": "middle",
      }), { valign: "middle" }),
      td([contactValue(ctx, item)], textStyle(ctx, { "vertical-align": "middle" }), { valign: "middle" }),
    ]),
  );

  const companyLine = [ctx.company, ctx.department].filter(Boolean).join(" · ");
  const social = socialBlock(ctx);

  const textColumn = table(ctx, [
    textRow(ctx, ctx.name ? text(ctx.name) : null, { "font-size": design.nameSize + 2, "font-weight": "bold", color: ctx.accent }),
    textRow(ctx, ctx.jobTitle ? text(ctx.jobTitle) : null, { "font-size": tiny + 1, "letter-spacing": "1.5px", "padding-top": 2 }),
    textRow(ctx, companyLine ? text(companyLine) : null, { color: ctx.muted, "padding-top": 2 }),
    ctx.name || ctx.jobTitle || companyLine ? accentBar : null,
    contactRows.length > 0 ? tr([td([table(ctx, contactRows)])]) : null,
    textRow(ctx, ctx.address ? multiline(ctx.address) : null, { color: ctx.muted, "font-size": Math.max(11, design.fontSize - 1), "padding-top": 6 }),
    social ? tr([td([social], { "padding-top": 12 })]) : null,
    trailingLogo ? tr([td([image(trailingLogo, ctx.logoHref)], { "padding-top": 12 })]) : null,
  ]);

  const mainRow = tr([
    leadImage ? td([image(leadImage, leadImage === ctx.logo ? ctx.logoHref : null)], { "padding-right": 18 }) : null,
    td([textColumn]),
  ]);

  const tagline = ctx.tagline
    ? tr([
        td([el("span", {}, { "font-style": "italic" }, [text(ctx.tagline)])], textStyle(ctx, { color: ctx.accent, "padding-top": 14 }), {
          colspan: leadImage ? 2 : undefined,
        }),
      ])
    : null;

  return wrap(ctx, table(ctx, [mainRow, tagline]));
}
