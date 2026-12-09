import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { currentBrand } from "@/lib/brand";
import { paletteVars } from "@/lib/brand/color";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

const LIGHTFOOT: Metadata = {
  title: { default: "Lightfoot", template: "%s · Lightfoot" },
  description: "A way to measure how well your body moves, not just what it weighs.",
  applicationName: "Lightfoot",
  appleWebApp: { capable: true, title: "Lightfoot", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32" }, { url: "/icons/icon-192.png", sizes: "192x192" }],
    apple: "/icons/apple-touch-icon.png",
  },
};

/** Tab title, home-screen name and icons follow the gym (see src/lib/brand). */
export async function generateMetadata(): Promise<Metadata> {
  const brand = await currentBrand();
  if (!brand) return LIGHTFOOT;
  const icon = brand.iconUrl;
  return {
    title: { default: brand.shortName, template: `%s · ${brand.shortName}` },
    description: `${brand.name}. Powered by Lightfoot.`,
    applicationName: brand.shortName,
    appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "default" },
    icons: { icon: [{ url: icon("favicon"), sizes: "32x32" }, { url: icon("192"), sizes: "192x192" }], apple: icon("apple") },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await currentBrand();
  return { width: "device-width", initialScale: 1, themeColor: brand?.palette.vivid ?? "#0f4c3f" };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = await currentBrand();
  return (
    <html lang="en-IN" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="font-sans" style={brand ? (paletteVars(brand.palette) as React.CSSProperties) : undefined}>
        {children}
      </body>
    </html>
  );
}
