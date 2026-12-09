import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/luckiest-guy";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sprite Squad",
  description: "Track our Fortnite sprite collection and pass sprites around the squad.",
};

export const viewport: Viewport = {
  themeColor: "#070814",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full font-sans text-slate-100">{children}</body>
    </html>
  );
}
