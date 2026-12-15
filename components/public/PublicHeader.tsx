//components/public/PublicHeader.tsx
//公開ページのヘッダー

"use client";

import Link from "next/link";
import { Menu } from "lucide-react";//ハンバーガータイプのドロワーアイコン
import { useState } from "react";
import { PublicDrawer } from "./PublicDrawer";
import Image from "next/image";

export function PublicHeader() {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-9000 border-b border-green-900/20 bg-green-700 text-white">
        <div className="relative mx-auto flex h-16 max-w-5xl items-center justify-center px-4">
          <Link
            href="/explore#top"
            className="text-center text-sm font-black leading-tight tracking-widest transition hover:opacity-80"
            aria-label="トップページへ移動"
            data-header-logo="" /* 【追加】ロゴオープニングの到着先の印 */
          >
              <Image
               src="/images/logo.png"
               alt="ARAO U-12 BASKETBALL CLUB"
               width={48} /* 【修正】実際の画像(正方形)と同じ比率にして、読み込み前も幅が変わらないようにする */
               height={48}
               priority
               className="h-12 w-auto"
              />
          </Link>

          <button
  type="button"
  onClick={() => setIsDrawerOpen(true)}
  className="absolute right-3 top-1/2 z-9999 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full p-2 transition hover:bg-white/10"
  aria-label="メニューを開く"
  aria-expanded={isDrawerOpen}
>
  <Menu size={28} />
</button>
        </div>
      </header>


      <PublicDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
      />
    </>
  );
}
