// app/(public)/layout.tsx
// 公開ページのレイアウト

import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { TopOpening } from "@/components/public/top-opening/TopOpening"; // ロゴオープニング
import { PublicAnalytics } from "@/components/public/analytics/PublicAnalytics"; // 【追加】GA4の制御と同意の表示(クライアント側)
import { AnalyticsSettingsLink } from "@/components/public/analytics/AnalyticsSettingsLink"; // 【追加】フッターの「アクセス解析の設定」ボタン
import { resolveAnalyticsConfig } from "@/lib/analytics/analytics-config"; // 【追加】環境変数から計測の設定を作る関数(無効ならnull)

type PublicLayoutProps = {
  children: React.ReactNode;
};

/**
 * 【修正】公開ページ共通のレイアウト。GA4は、環境変数の条件がそろうときだけ、制御と同意の表示を出す(無効なら何も追加しない)。
 * @param props 子のページ。
 * @returns 公開ページの枠。
 */
export default function PublicLayout({ children }: PublicLayoutProps) {
  const analyticsConfig = resolveAnalyticsConfig(process.env); // 【追加】計測の設定(無効ならnull)

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-white">
      {/* ロゴオープニング(トップページを新しく開いたときだけ再生。判定は画面表示前に行う) */}
      <TopOpening />
      <PublicHeader />
      {/* 【追加】GA4の制御と同意の表示。公開ページの外へ移ると、画面から外れて計測を止める */}
      {analyticsConfig ? <PublicAnalytics config={analyticsConfig} /> : null}

      <main id="top" className="flex-1 scroll-mt-20 pb-12 sm:pb-16">
        <div className="mx-auto w-full max-w-5xl px-5 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* 【追加】トップページの固定背景(写真)より前面に出すため、フッターを前面の層に置く。他のページの見た目は変わらない */}
      <div className="relative z-10">
        <PublicFooter
          analyticsSettings={
            analyticsConfig ? <AnalyticsSettingsLink config={analyticsConfig} /> : null
          } /* 【追加】同意の変更・撤回のボタン */
        />
      </div>
    </div>
  );
}