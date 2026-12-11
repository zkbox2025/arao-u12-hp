// app/(public)/layout.tsx
// 公開ページのレイアウト

import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { TopOpening } from "@/components/public/top-opening/TopOpening"; // 【追加】ロゴオープニング

type PublicLayoutProps = {
  children: React.ReactNode;
};

export default function PublicLayout({ children }: PublicLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-white">
      {/* 【追加】ロゴオープニング(トップページを新しく開いたときだけ再生。判定は画面表示前に行う) */}
      <TopOpening />
      <PublicHeader />

      <main id="top" className="flex-1 scroll-mt-20 pb-12 sm:pb-16">
        <div className="mx-auto w-full max-w-5xl px-5 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* 【追加】トップページの固定背景(写真)より前面に出すため、フッターを前面の層に置く。他のページの見た目は変わらない */}
      <div className="relative z-10">
        <PublicFooter />
      </div>
    </div>
  );
}