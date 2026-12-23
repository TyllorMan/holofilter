import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const brand = Big_Shoulders({
  variable: "--font-brand",
  subsets: ["latin"],
  weight: "800",
  adjustFontFallback: false,
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const site = "https://tyllorman.github.io/holofilter/";
const title = "HoloFilter";
const description = "Filtros de rosto em quatro projeções para pirâmide holográfica";
const preview = {
  url: `${site}holofilter-preview.png`,
  type: "image/png",
  width: 1200,
  height: 630,
  alt: "HoloFilter com a logo do 10 Dimensões 2026",
};

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: site,
    title,
    description,
    images: [preview],
  },
  twitter: { card: "summary_large_image", title, description, images: [preview] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#000000" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable} ${brand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
