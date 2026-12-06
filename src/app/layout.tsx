import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { siteUrl } from "@/config/site";
import { en } from "@/i18n/en";
import "./globals.css";

const base = siteUrl();
const socialImage = { url: "/og-image.png", width: 1200, height: 630, alt: "Signature Studio — email signature editor with live preview" };

export const metadata: Metadata = {
  title: en.meta.title,
  description: en.meta.description,
  applicationName: "Signature Studio",
  ...(base ? { metadataBase: base, alternates: { canonical: "/" } } : {}),
  openGraph: {
    type: "website",
    siteName: "Signature Studio",
    title: en.meta.title,
    description: en.meta.description,
    locale: "en_US",
    alternateLocale: ["tr_TR"],
    ...(base ? { url: "/", images: [socialImage] } : {}),
  },
  twitter: {
    card: base ? "summary_large_image" : "summary",
    title: en.meta.title,
    description: en.meta.description,
    ...(base ? { images: [socialImage.url] } : {}),
  },
  referrer: "no-referrer",
  robots: { index: true, follow: true },
  icons: { icon: "/favicon.png" },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f1ec" },
    { media: "(prefers-color-scheme: dark)", color: "#131311" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        {/* Applies saved theme/language before paint; external file keeps the CSP free of inline code. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme-init.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
