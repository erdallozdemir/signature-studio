/**
 * Clipboard helpers that report honestly what was copied.
 *
 * Rich copy writes both text/html and text/plain. It tries the async
 * Clipboard API (ClipboardItem) first, then the synchronous `copy` event
 * (document.execCommand), which also carries both flavours. If neither
 * works the caller gets "failed" and must offer manual copying — a plain
 * text fallback is never reported as a formatted copy.
 */

export type CopyResult = "copied" | "failed";

function copyViaEvent(data: Record<string, string>): boolean {
  let written = false;
  const onCopy = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    for (const [type, value] of Object.entries(data)) event.clipboardData.setData(type, value);
    event.preventDefault();
    written = true;
  };
  document.addEventListener("copy", onCopy);
  try {
    const ok = document.execCommand("copy");
    return ok && written;
  } catch {
    return false;
  } finally {
    document.removeEventListener("copy", onCopy);
  }
}

/** Copy formatted HTML (with a plain-text alternative). */
export async function copyRich(html: string, text: string): Promise<CopyResult> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return "copied";
    } catch {
      /* fall through to the copy-event method */
    }
  }
  return copyViaEvent({ "text/html": html, "text/plain": text }) ? "copied" : "failed";
}

/** Copy plain text only. */
export async function copyText(text: string): Promise<CopyResult> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return "copied";
    } catch {
      /* fall through */
    }
  }
  return copyViaEvent({ "text/plain": text }) ? "copied" : "failed";
}
