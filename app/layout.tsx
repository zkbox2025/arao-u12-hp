// app/layout.tsx
//HP全ページ共通のレイアウト

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ARAO U-12 BASKETBALL CLUB",
  description:
    "熊本県荒尾市を拠点に活動するミニバスケットボールクラブ、ARAO U-12 BASKETBALL CLUBの公式ホームページです。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      data-scroll-behavior="smooth" /* 【追加】Next.js 16で、画面遷移時にsmoothスクロールを一時的にautoへ切り替えさせ、遷移先を最上部から表示する属性 */
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}