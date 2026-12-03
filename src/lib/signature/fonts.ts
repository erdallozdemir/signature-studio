import type { FontId } from "./types";

/**
 * Web-safe font stacks for signatures. These are independent of the
 * application's own UI font. Quotes inside stacks are single quotes so the
 * stack can sit in a double-quoted style attribute.
 */
export const FONT_STACKS: Record<FontId, { label: string; stack: string }> = {
  arial: { label: "Arial", stack: "Arial, Helvetica, sans-serif" },
  helvetica: { label: "Helvetica", stack: "Helvetica, Arial, sans-serif" },
  verdana: { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  tahoma: { label: "Tahoma", stack: "Tahoma, Verdana, Segoe, sans-serif" },
  trebuchet: { label: "Trebuchet MS", stack: "'Trebuchet MS', Helvetica, sans-serif" },
  georgia: { label: "Georgia", stack: "Georgia, 'Times New Roman', Times, serif" },
  times: { label: "Times New Roman", stack: "'Times New Roman', Times, serif" },
};
