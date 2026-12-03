/**
 * Social icon hosting for EXPORTED signatures.
 *
 * Exported signatures need absolute HTTPS icon URLs. They will be served by
 * jsDelivr from this project's public GitHub repository, pinned to an
 * immutable commit SHA — never a branch or tag, which can change.
 *
 * The commit below is the initial release, which contains public/icons/social.
 * If any value is invalid, `exportIconBaseUrl()` returns `null` and exported
 * signatures fall back to readable text links. To update the icons, commit the
 * new PNGs first, then point `commit` at that SHA.
 *
 * Availability of a third-party CDN can never be guaranteed; see
 * docs/DEVELOPMENT.md → "Social icons".
 */
export const ICON_CDN = {
  owner: "erdallozdemir",
  repo: "signature-studio",
  commit: "d457e4b37738dbfdad1752893dfdd4d3d3a066ca",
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
