# Signature Studio

[![CI](https://github.com/erdallozdemir/signature-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/erdallozdemir/signature-studio/actions/workflows/ci.yml)

**[Live Demo](https://signature-studio-iota.vercel.app/)**

A free, open-source email signature generator that runs entirely in your
browser. No account, no backend, no tracking, no watermark.

![Signature Studio in the light theme](docs/screenshots/desktop-light.png)

| Dark theme | Mobile |
| --- | --- |
| ![Signature Studio in the dark theme](docs/screenshots/desktop-dark.png) | ![Signature Studio on a phone](docs/screenshots/mobile-light.png) |

## Features

- Four templates: Classic, Corporate, Minimal and Modern.
- Every field is optional; empty fields leave no gaps.
- Clickable phone, email, website and social links, with input validation.
- Logo and photo from a file or a public HTTPS URL, with in-browser crop,
  resize and compression. Circular photos become transparent PNGs, and image
  metadata is stripped.
- Colors, web-safe fonts, sizes and label language, with a live preview on a
  light or dark background.
- Copy for Gmail or Outlook, HTML source, a `.htm` file, plain text, and a JSON
  settings file for backup.
- Gmail signature size meter.
- Step-by-step setup guides for Gmail, Outlook, Apple Mail and Thunderbird.
- English and Turkish interface, light and dark themes, keyboard accessible,
  responsive down to 320 px.

## Privacy

- Your details never leave your browser; the app has no server-side code.
- Saving a draft is off by default. When enabled, it uses this browser's
  `localStorage`, and uploaded images are never stored.
- A hosted image URL you enter is fetched from that host. Exported social
  icons are loaded from jsDelivr by your recipients' mail apps. Mail providers
  handle signatures under their own policies.

## Email client compatibility

The generated HTML uses conservative email markup: tables, inline styles and
explicit image sizes, with no scripts, SVG or CSS classes.

| Client | Status |
| --- | --- |
| Gmail (web) | Tested with real accounts on 2026-12-03 |
| Outlook on the web | Tested with real accounts on 2026-12-03 |
| New Outlook for Windows, classic Outlook, Apple Mail, Thunderbird, mobile apps | Not tested |

All four templates were pasted into each client, sent between the two
providers and checked in the received message, in light and dark themes.
Clients that are not listed as tested may render signatures differently. Known
client behaviors (for example, Gmail removing the Arial font when you paste,
or Outlook on the web removing `tel:` links) are documented in
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#email-client-compatibility).

## Tech stack

Next.js (static export) · React · TypeScript · Tailwind CSS · Zod ·
Lucide icons · Vitest · Playwright

## Getting started

Requires Node.js 22.22.2+, 24.15+ (recommended) or 26+, and npm.

```bash
npm ci
npm run dev
```

Build, testing, architecture and deployment notes are in
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## License

[MIT](LICENSE) © 2026 Erdal Özdemir.

The Instrument Sans and Instrument Serif fonts are licensed under the SIL Open
Font License 1.1 (`public/fonts/`). Icon sources and licenses are listed in
[docs/ICONS.md](docs/ICONS.md). Brand names and logos belong to their owners.
