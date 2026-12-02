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
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
