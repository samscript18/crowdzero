import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  ...(process.env.APP_URL
    ? { metadataBase: new URL(process.env.APP_URL) }
    : {}),
  title: {
    default: "CROWDZERO — Know who beats the crowd",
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
      <body>{children}</body>
    </html>
  );
}
