import type { Metadata, Viewport } from "next";
import { Anton, IBM_Plex_Mono, Inter, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";
import SakugaLoader from "@/components/sakuga/SakugaLoader";

const display = Anton({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400"],
});

const jp = Zen_Kaku_Gothic_New({
  variable: "--font-jp",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Manhwa Shelf — 漫画本棚",
  description: "A personal manga shelf: search, track, and remember where you stopped.",
};

export const viewport: Viewport = {
  themeColor: "#0b0a12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${jp.variable} ${sans.variable} ${mono.variable} h-full`}>
      <body className="min-h-full">
        <div className="manga-bg" aria-hidden />
        <div className="screentone" aria-hidden />
        <div className="speed-lines" aria-hidden />
        <SakugaLoader />
        {children}
      </body>
    </html>
  );
}
