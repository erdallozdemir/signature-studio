# Changelog

All notable changes to this project are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-07

First public release.

### Features

- Four email signature templates: Classic, Corporate, Minimal and Modern.
- Live preview on a light or dark background; every field is optional and
  empty fields leave no gaps.
- Clickable phone, email, website and social links (LinkedIn, GitHub,
  Instagram, Facebook, X, YouTube, WhatsApp, Telegram, personal website), with
  input validation.
- Logo and photo from a file or a public HTTPS URL, with in-browser crop,
  resize and compression; circular photos become transparent PNGs and image
  metadata is removed.
- Colors, web-safe fonts, sizes and label language.
- Export: rich copy for Gmail and Outlook, HTML source, `.htm` download, plain
  text, and a JSON settings file for backup and restore.
- Gmail signature size meter and a warning when local images would be lost.
- Setup guides for Gmail, Outlook, Apple Mail and Thunderbird.
- English and Turkish interface, light and dark themes, keyboard accessible,
  responsive down to 320 px. Saving a draft is opt-in.

### Security and privacy

- Browser-only: no backend, no account, no analytics.
- Hash-based script CSP injected into every exported page after the build,
  plus CSP, HSTS, COOP/CORP, `Permissions-Policy`, `X-Frame-Options`,
  `frame-ancestors 'none'` and `Referrer-Policy` headers.
- Protocol allowlists for links and images; `javascript:`, `data:` and other
  schemes are rejected. Invisible control and bidirectional override
  characters are removed from user text.
- Exported social icons are served by jsDelivr from this repository, pinned
  to a commit SHA.

### Compatibility

- Tested by hand with real accounts in Gmail (web) and Outlook on the web on
  2026-12-03. Other email clients have not been tested.

### Project

- GitHub Actions CI: lint, typecheck, unit tests, production build, CSP
  verification, and Playwright end-to-end, accessibility (axe) and security
  tests in Chromium, Firefox and WebKit.
- `robots.txt` and `sitemap.xml` generated from the production URL.
- Node.js requirement aligned with the toolchain: 22.22.2+, 24.15+ or 26+.

[1.0.0]: https://github.com/erdallozdemir/signature-studio/releases/tag/v1.0.0
