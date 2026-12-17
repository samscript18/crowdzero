import type { Metadata } from "next";
import { ThemeProvider } from "@/components/theme-provider";
import { Suspense } from "react";
import "./globals.css";
import "./design.css";
import "./refinements.css";
import "./workspace-polish.css";
import "./landing-hero.css";
import "./surface-layout.css";
import localFont from "next/font/local";
import { SiteMotion } from "@/components/site-motion";
const sans = localFont({
  src: "./fonts/geist.woff2",
  variable: "--font-geist",
  display: "swap",
});
const mono = localFont({
  src: "./fonts/geist-mono.woff2",
  variable: "--font-geist-mono",
  display: "swap",
});
export const metadata: Metadata = {
  ...(process.env.APP_URL
    ? { metadataBase: new URL(process.env.APP_URL) }
    : {}),
  title: {
    default: "CROWDZERO | Know who beats the crowd",
    template: "%s · CROWDZERO",
  },
  description:
    "The audit layer for social trading. Reputation, consensus, exposure and proof, built on Centaur data.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="light">
      <body className={`${sans.variable} ${mono.variable}`}>
        <ThemeProvider>
          <Suspense fallback={null}>
            <SiteMotion />
          </Suspense>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
