import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Mono } from "next/font/google";
import type { CSSProperties } from "react";

import { PALETTE } from "@/lib/palette";
import { SITE } from "@/lib/view";

import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  axes: ["opsz", "SOFT"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

const origin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: SITE.title,
  description: SITE.description,
  authors: [{ name: SITE.author, url: SITE.authorUrl }],
  openGraph: {
    title: SITE.title,
    description: SITE.description,
    type: "website",
    locale: "en_GB",
    siteName: SITE.name,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: PALETTE.paper,
};

const palette = {
  "--paper": PALETTE.paper,
  "--card": PALETTE.card,
  "--ink": PALETTE.ink,
  "--ink-soft": PALETTE.inkSoft,
  "--route": PALETTE.route,
  "--route-ink": PALETTE.routeInk,
  "--zone-forest": PALETTE.zones.forest,
  "--zone-heath": PALETTE.zones.heath,
  "--zone-moorland": PALETTE.zones.moorland,
  "--zone-alpine": PALETTE.zones.alpine,
  "--zone-nival": PALETTE.zones.nival,
} as CSSProperties;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fraunces.variable} ${plexMono.variable}`} style={palette}>
      <body>{children}</body>
    </html>
  );
}
