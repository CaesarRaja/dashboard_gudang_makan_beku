import type { Metadata } from "next";
import {
  Radio_Canada_Big,
  Red_Hat_Mono,
  Wix_Madefor_Display,
} from "next/font/google";

import "./globals.css";

const display = Wix_Madefor_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-wix",
  display: "swap",
});

const body = Radio_Canada_Big({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-radio",
  display: "swap",
});

const mono = Red_Hat_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-redhat",
  display: "swap",
});

export const metadata: Metadata = {
  title: "IIoT Monitoring Gudang Beku — Kelompok 3",
  description:
    "Dashboard real-time monitoring suhu dan kelembapan gudang makanan beku berbasis MQTT over Secure WebSocket (HiveMQ).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <noscript>
          <div className="border-b-2 border-danger bg-danger-container px-4 py-3 text-center text-sm leading-6 font-semibold text-on-danger-container">
            JavaScript nonaktif di browser ini. Dashboard memerlukan JavaScript
            untuk terhubung ke MQTT dan menampilkan data secara real-time.
            Aktifkan JavaScript untuk alamat ini (ikon pengaturan situs di kiri
            address bar), lalu muat ulang halaman.
          </div>
        </noscript>
        {children}
      </body>
    </html>
  );
}
