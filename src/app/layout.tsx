import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

const sans = localFont({
  src: "../fonts/archivo.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

const mono = localFont({
  src: [
    { path: "../fonts/plex-mono-400.woff2", weight: "400" },
    { path: "../fonts/plex-mono-500.woff2", weight: "500" },
    { path: "../fonts/plex-mono-600.woff2", weight: "600" },
  ],
  variable: "--font-mono",
  display: "swap",
  preload: false,
});

const url = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const title = "Sigap · Asisten WhatsApp AI untuk toko online";
const description =
  "Demo asisten WhatsApp AI untuk toko online: cek stok per warna, hitung ongkir, buat pesanan sampai pembayaran terkonfirmasi, dan dashboard pemilik yang memantau semuanya secara langsung. Proyek konsep, tokonya fiktif.";

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title,
  description,
  applicationName: "Sigap",
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Sigap", title, description, url: "/", locale: "id_ID", alternateLocale: ["en_US"], images: [{ url: "/og.png", width: 1200, height: 630, alt: title }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
  // Demo untuk bisnis fiktif, jadi tidak perlu muncul di mesin pencari.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#f3f1ec", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${sans.variable} ${mono.variable}`} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
