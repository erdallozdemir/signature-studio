/**
 * Minimal — compact and text-first. No rules or color blocks; contacts flow
 * inline and social links are always plain text, so it reads well with or
 * without images.
 */
import type { RenderContext } from "../context";
import { text, type Html } from "../html";
import { contactValue, image, inlineList, multiline, socialBlock, table, td, textRow, tr, wrap } from "../parts";

export function renderMinimal(ctx: RenderContext): Html {
  const { design } = ctx;
  const small = Math.max(11, design.fontSize - 1);
  const leadImage = ctx.photo ?? ctx.logo;
  const trailingLogo = ctx.photo && ctx.logo ? ctx.logo : null;

  const role = [ctx.jobTitle, ctx.department, ctx.company].filter(Boolean).map((part) => text(part));
  const contacts = ctx.contacts.map((item) => contactValue(ctx, item));
  const social = socialBlock(ctx, { forceText: true, color: ctx.muted });

  const footer = [ctx.address ? multiline(ctx.address) : null, ctx.tagline ? text(ctx.tagline) : null].filter(
    (x): x is Html => Boolean(x),
  );

  const textColumn = table(ctx, [
    textRow(ctx, ctx.name ? text(ctx.name) : null, { "font-size": design.nameSize, "font-weight": "bold" }),
    textRow(ctx, inlineList(ctx, role), { color: ctx.muted }),
    textRow(ctx, inlineList(ctx, contacts), { "padding-top": 6 }),
    social ? tr([td([social], { "padding-top": 4 })]) : null,
    textRow(ctx, inlineList(ctx, footer), { color: ctx.muted, "font-size": small, "padding-top": 6 }),
    trailingLogo ? tr([td([image(trailingLogo, ctx.logoHref)], { "padding-top": 10 })]) : null,
  ]);

  const row = tr([
    leadImage
      ? td([image(leadImage, leadImage === ctx.logo ? ctx.logoHref : null)], { "padding-right": 14, "vertical-align": "middle" }, { valign: "middle" })
      : null,
    td([textColumn], { "vertical-align": "middle" }, { valign: "middle" }),
  ]);

  return wrap(ctx, table(ctx, [row]));
}
