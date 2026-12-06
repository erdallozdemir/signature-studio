# Development guide

## Setup

Requirements: Node.js 22.22.2+, 24.15+ or 26+ (developed and tested in CI on Node 24) and npm.
These ranges come from the test tooling (Vitest, jsdom, axe-core); see `engines` in `package.json`.

```bash
npm ci
npx playwright install chromium firefox webkit   # for end-to-end tests
npm run dev                                       # http://localhost:3000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | Static export to `out/`, then `scripts/csp-postbuild.mjs` injects a hash-based script CSP into every HTML page |
| `npm run start` | Serves `out/` on port 4173 with the headers from `vercel.json` (`scripts/serve-static.mjs`) |
| `npm run lint` / `npm run typecheck` | ESLint (flat config) / `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright against the production build (run `npm run build` first) |
| `npm run check` | All of the above in order |
| `node scripts/verify-csp.mjs` | After a build: fails unless every exported page has a meta CSP whose `script-src` hashes cover all of its inline scripts |
| `npm run icons` | Regenerates `public/icons/social/*.png` and `public/favicon.png` |
| `npm run fonts` | Copies the self-hosted fonts and their licenses into `public/fonts/` |
| `npm run screenshots` | Captures `docs/screenshots/` and `public/og-image.png` from a running `npm run start` (built-in fictional sample data) |

## Architecture

```
src/
  app/                Next.js shell (layout, global CSS, fonts, theme tokens)
  components/
    ui.tsx            Accessible primitives (Button, fields, Slider, Segmented, Tabs, Dialog)
    studio/           Feature panels: Details, Images (+ Cropper), Social, Design,
                      Preview, Export, Guides, Data
  hooks/useImageAsset.ts   Image state machine: load → validate → crop → render → object URL
  i18n/               en.ts (source of truth), tr.ts (typed against it), provider
  config/icons.ts     The single place where the icon CDN is configured
  lib/
    signature/        Pure signature engine (no DOM, no React)
      generate.ts     generateSignature(input, options) → { html, text, warnings, charCount }
      context.ts      Validates input and builds a render context
      html.ts         Typed HTML builder: el() allowlists tags, attributes, CSS and URL schemes; text() escapes
      parts.ts        Shared table/text/link/image building blocks
      templates/      classic, corporate, minimal, modern
      preview.ts      Wraps a signature into the sandboxed preview document
    security/         escape, URL normalization, color helpers
    image/            Magic-byte and header validation, canvas processing, crop math
    export/           Settings file (Zod), clipboard, downloads
    phone.ts          E.164 normalization, tel: and wa.me links
    storage.ts        Opt-in localStorage draft and preferences
    zod.ts            Zod configured with jitless: true (required by the CSP)
```

Design principles:

- **The engine is pure.** `generateSignature` takes plain data and returns
  strings. It is used for the preview, every export, and the tests.
- **HTML is built, never concatenated.** Templates only use `el()`/`text()`,
  which reject unknown tags, attributes, CSS properties, unsafe CSS values and
  URL schemes. Event handler attributes, `class`, `style` blocks, scripts, SVG,
  `data:`/`javascript:` URLs cannot be produced.
- **The app never uses `dangerouslySetInnerHTML`** (enforced by ESLint
  `react/no-danger`). The preview is an `<iframe srcdoc>` with
  `sandbox="allow-same-origin"` (no `allow-scripts`), its own restrictive CSP,
  and `<base target="_blank">`; clicks inside it are cancelled.
- **Preview vs. export.** The preview uses local icons (`/icons/social`) and
  `blob:` URLs for uploaded images. Exports never contain `blob:` URLs: local
  images are omitted unless the user provides a public HTTPS URL, and icons
  fall back to text links until a CDN is configured.

## Security

- `vercel.json` sets CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, COOP/CORP, `Permissions-Policy` and HSTS.
  The header CSP allows `'unsafe-inline'` scripts because a static export
  cannot know Next.js's inline script hashes in advance; the build therefore
  adds a second CSP as a `<meta>` tag with `script-src 'self' 'sha256-…'`.
  Browsers enforce both policies, so only hashed inline scripts run.
  `scripts/verify-csp.mjs` checks this on every page of the build (also in CI).
- No `eval`: Zod runs in `jitless` mode (`src/lib/zod.ts`).
- URLs: only `http(s)` for links (credentials, IP hosts, odd ports, control
  characters rejected), only absolute `https` for images, `mailto:` and
  `tel:+` for contacts.
- Imported settings files are size-limited (64 KB), versioned and validated
  with strict Zod schemas; unknown keys are rejected.
- Images: max 10 MB, 8000 px per side, 40 MP; type detected by magic bytes
  (PNG, JPEG, WebP); SVG and other formats refused; header dimensions checked before
  decoding; output re-encoded through a canvas, which drops metadata.

## Tests

**Unit (Vitest, `tests/unit/`)** — 222 tests: escaping and URL rules, phone
normalization, social URL resolution, every template with empty/full/hostile
input against an email-safety checker (allowed tags, no event handlers, no
`class`, safe schemes, image dimensions and `alt`, no flex/grid/positioning),
plain text output, Gmail limit, settings import/export, image validation and
metadata detection with byte-level fixtures, crop math, i18n key parity,
storage, and the site URL used by metadata, `robots.txt` and `sitemap.xml`.

**End-to-end (Playwright, `e2e/`)** against the production build served with
the real headers:

| Spec | Chromium | Firefox / WebKit |
| --- | --- | --- |
| `core` — form → preview, i18n, theme, validation, XSS, downloads | ✓ | ✓ |
| `images` — upload, drag-drop, crop, circle PNG, metadata stripped (EXIF/GPS/tEXt), limits, SVG refusal, dark-logo warning, export dialog | ✓ | — |
| `export` — clipboard HTML/text, `.htm`, JSON round trip, draft opt-in and deletion | ✓ | — |
| `security` — headers, CSP violations, no third-party requests, iframe sandbox | ✓ | — |
| `a11y` — axe (WCAG 2.1 A/AA) in light/dark, Turkish and dialogs; keyboard | ✓ | — |
| `responsive` — no overflow at 320, 375, 430, 768, 1024, 1440, 1920 px; saves screenshots to `test-results/responsive/` | ✓ | — |
| `audit/scenarios` — user journeys A–F (all fields and links in every template, logo/photo crop+resize+download, external images incl. CORS/404/broken/unreachable, minimal and empty forms), every customization option, `.htm` opened as a standalone page | ✓ | — |
| `audit/exports` — local-image matrix (7 combinations × 4 export actions), social/contact edge cases, Gmail meter = exported HTML length (normal/near/over), full JSON round trip, hostile JSON, clipboard fallbacks | ✓ | — |
| `audit/platform` — XSS/attribute injection, malicious image files, network privacy log, production headers + CSP, Turkish UI completeness, theme/language/draft persistence | ✓ | — |
| `audit/cross` — core journey and responsive light/dark checks (no overflow or clipped controls) | ✓ (7 widths × 2 themes) | ✓ (375 and 1440 px × 2 themes) |

The audit specs write evidence (exported HTML, downloaded files, optimized images, screenshots, logs) to the git-ignored `audit-artifacts/` folder. External image hosts are **simulated** with Playwright routing (`https://img.audit.test`), so no third-party server is contacted.

`audit/real-network` is opt-in and uses real public images (Wikimedia with CORS, Google without CORS, a real 404, an HTML page and an unresolvable `.invalid` host):

```bash
REAL_NETWORK=1 npx playwright test e2e/audit/real-network.spec.ts --project=chromium
```

Automated accessibility scans find only part of real issues; a screen-reader
pass has not been done.

**Continuous integration** — `.github/workflows/ci.yml` runs on every push to
`main` and every pull request (Ubuntu, Node 24, read-only token, actions pinned
to commit SHAs): `npm ci`, ESLint, TypeScript, Vitest, production build,
`scripts/verify-csp.mjs`, then the full Playwright suite (Chromium, Firefox,
WebKit, including axe). The HTML report is uploaded when a step fails.

## Social icons

Icons are generated by `npm run icons` (see [ICONS.md](ICONS.md) for sources
and licenses). Exported signatures need absolute HTTPS URLs, so they are served
by jsDelivr from this repository, **pinned to a commit SHA** (never a branch or
tag, which can change):

```
https://cdn.jsdelivr.net/gh/erdallozdemir/signature-studio@d457e4b37738dbfdad1752893dfdd4d3d3a066ca/public/icons/social/<name>.png
```

The value lives in `src/config/icons.ts`. All nine icons were checked on
2026-12-03: HTTP 200, `image/png`, byte-identical to the files in the
repository, `Access-Control-Allow-Origin: *` and an immutable one-year cache.
Each exported icon has the platform name as its `alt` text, so the link stays
readable when a mail app blocks images.

To change the icons: commit the new PNGs, then set `commit` to that SHA and
rebuild. If the config is invalid, exports fall back to text links. A
third-party CDN's availability can never be guaranteed; users who need full
control can host the PNGs themselves.

## Deployment (Vercel)

The app is a static export, so any static host works. `vercel.json` sets the
build command (`npm run build`), the output directory (`out`), clean URLs and
the security headers.

Production: <https://signature-studio-iota.vercel.app>, deployed with the
Vercel CLI on the Hobby plan.

`framework` is set to `null` ("Other") on purpose. With the Next.js preset,
Vercel's Next.js adapter collects the build output before
`scripts/csp-postbuild.mjs` runs, so the deployed HTML would lack the
hash-based CSP. With "Other", the post-processed `out/` folder is served
as-is.

The canonical, `og:url`, `og:image` and `twitter:image` tags need an
absolute address. On Vercel, the production domain
(`VERCEL_PROJECT_PRODUCTION_URL`) is used automatically. Elsewhere, set
`NEXT_PUBLIC_SITE_URL=https://your-domain` at build time. Without either,
those tags are left out; the title, description and other Open Graph tags are
always present. The same URL feeds `robots.txt` (its `Sitemap:` line) and
`sitemap.xml` (`src/app/robots.ts`, `src/app/sitemap.ts`); without it, robots
allows everything and the sitemap is empty.

## Email client compatibility

Last updated: 2026-12-03.

Gmail (web) and Outlook on the web were tested by hand on 2026-12-03 with real
accounts: all four templates were pasted into each signature editor, saved,
inserted into a message and sent to the other provider. The received messages
were compared with the sent ones (links, images, colors, fonts, layout), in the
light and dark themes of both clients. Test data was fictional; the hosted logo
was a public Wikimedia PNG. Other clients have not been tested.

| Client | Paste / install method | Status |
| --- | --- | --- |
| Gmail (web) | Copy for Gmail → Settings → Signature | **Pass** (4/4 templates, see notes) |
| Outlook on the web | Copy for Outlook → Settings → Accounts → Signatures | **Pass** (4/4 templates, see notes) |
| New Outlook for Windows | Copy for Outlook → Settings → Accounts → Signatures | Not tested |
| Classic Outlook (Windows) | Paste, or `.htm` file in the Signatures folder | Not tested |
| Apple Mail (macOS) | Paste into Settings → Signatures | Not tested |
| Thunderbird | HTML source or `.htm` file | Not tested |
| Mobile mail apps | Mostly plain-text signatures, set up separately | Not tested |

What worked in both clients: the table layout, accent rule and dividers,
colors, font sizes, bold/italic, the hosted logo at 120 × 90, all web, social
and `mailto:` links, Turkish characters and the casing typed by the user. Gmail
accepted every template without a length error. In Outlook's dark mode the
colors are adjusted automatically and stay readable; Gmail's dark theme shows
the message body on a light background.

Client behavior seen in the real tests (not product bugs, but worth knowing):

- **Gmail removes Arial when you paste.** Arial is Gmail's own default font, so
  its editor drops `font-family: Arial…`. Other fonts (tested: Georgia) are
  kept. Recipients in other clients then see their own default sans-serif
  (Outlook showed Segoe UI). Pick another font if the exact font matters.
- **Outlook on the web removes `tel:` links when it sends.** The phone numbers
  arrive as plain text; Gmail then turns them into its own blue links. Gmail
  also links street addresses to Google Maps.
- **Gmail's Insert image has no upload from the computer**, only a web
  address (URL) or Google Drive. The in-app guide was corrected accordingly.
- **Outlook inserts a local picture at its pixel size.** The optimized images
  are 2× for sharp screens, so a 160 px photo first appears twice as large and
  has to be resized to the display size. The in-app guide now says so. After
  resizing, the circular photo kept its transparent corners and arrived inline
  in Gmail (not as an attachment).
- Messages between two brand-new test accounts went to Outlook's Junk folder,
  where images are blocked until you choose *Show content*; the logo's alt text
  was shown instead.

Also verified automatically: the generated HTML passes the automated
email-safety checks above, rich clipboard copy produces both `text/html` and
`text/plain` in Chromium, and the guide steps match each vendor's help pages
as of the date above.

### Manual test checklist

For each client in the table, with the Classic and Modern templates:

- [ ] Paste succeeds; layout, colors and font sizes match the preview.
- [ ] Hosted logo and photo appear at the right size (also on a retina screen).
- [ ] Circular photo keeps a transparent background.
- [ ] Social icons (once configured) load; text links work when not.
- [ ] `tel:`, `mailto:` and web links open correctly.
- [ ] Signature survives sending: check the received email in another client.
- [ ] Dark mode in the receiving client keeps text readable.
- [ ] Reply/forward keeps the signature intact.
- [ ] Gmail accepts the signature without a length error.

## Known limitations

- Only Gmail (web) and Outlook on the web have been tested in real accounts
  (see above). Other clients are untested and may render differently.
- Local images cannot appear in an exported signature; they need a public
  HTTPS URL that the user hosts.
- Remote image URLs that do not send CORS headers can be shown but not
  cropped or optimized.
- Exported social icons depend on jsDelivr being reachable from the
  recipient's mail app; the platform name is shown as alt text otherwise.
- The Gmail meter estimates the generated HTML length; Gmail may rewrite
  pasted HTML and count differently.
- Phone numbers must include a country code to become links; numbers are not
  validated against national numbering plans.
- Classic Outlook may ignore some CSS (for example `border-radius`, which the
  templates avoid) and handles images at its own DPI.
- Rich clipboard copy depends on browser permissions; when it fails, a manual
  copy dialog opens instead.
- Disclaimer templates are generic samples, not legal advice.
- Names, titles and company names are shown exactly as typed. Templates never change the case of user text (case rules depend on the text's language); only the app's own labels, such as PHONE / TELEFON, are capitalised.
