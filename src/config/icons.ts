/**
 * Social icon hosting for EXPORTED signatures.
 *
 * Exported signatures need absolute HTTPS icon URLs. They will be served by
 * jsDelivr from this project's public GitHub repository, pinned to an
 * immutable commit SHA — never a branch or tag, which can change.
 *
 * Until the repository exists and the three values below are filled in,
 * `exportIconBaseUrl()` returns `null` and exported signatures render social
 * links as readable text links instead of icons. Nothing is guessed.
 *
 * Example once published:
 *   owner:  "your-github-user"
 *   repo:   "signature-studio"
 *   commit: "<40-character commit SHA that contains public/icons/social>"
 *
 * Availability of a third-party CDN can never be guaranteed; see
 * docs/DEVELOPMENT.md → "Social icons".
 */
export const ICON_CDN = {
  owner: "",
  repo: "",
  commit: "",
} as const;

/** Icons in the in-app preview are served from this app (public/icons/social). */
export const PREVIEW_ICON_BASE = "/icons/social";

const OWNER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const REPO = /^[a-z\d._-]{1,100}$/i;
const SHA = /^[0-9a-f]{40}$/;

export function buildIconCdnBase(config: { owner: string; repo: string; commit: string }): string | null {
  if (!OWNER.test(config.owner) || !REPO.test(config.repo) || !SHA.test(config.commit)) return null;
  return `https://cdn.jsdelivr.net/gh/${config.owner}/${config.repo}@${config.commit}/public/icons/social`;
}

export function exportIconBaseUrl(): string | null {
  return buildIconCdnBase(ICON_CDN);
}
