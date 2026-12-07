// app/(club-app)/club/[clubSlug]/_components/ClubAppBadgeSync.tsx
// アプリの起動時・画面を開き直したとき・画面移動のときに、アイコンの未読バッジを最新にする(画面表示なし)

"use client";

import {
  usePathname,
} from "next/navigation";
import {
  useEffect,
} from "react";

import {
  syncAppBadge,//サーバーの未読数をバッジへ反映する関数
} from "@/app/(club-app)/club/club-app-badge";

/**
 * 未読バッジの同期Component。何も表示しない。
 * 起動時・画面移動時・アプリへ戻ったとき・オンラインへ復帰したときに更新する。
 */
export function ClubAppBadgeSync() {
  const pathname = usePathname(); // 現在のパスを返すhook

  useEffect(() => { // 起動時と画面移動時に更新するhook
    void syncAppBadge(); // バッジ更新の実行
  }, [pathname]);

  useEffect(() => { // アプリへ戻ったときに更新するhook
    /** 画面が見える状態に戻ったときだけ更新する。 */
    function handleVisibility() { // visibilitychangeの処理関数
      if (document.visibilityState === "visible") {
        void syncAppBadge();
      }
    }
    window.addEventListener("online", handleVisibility); // イベント登録メソッド
    document.addEventListener("visibilitychange", handleVisibility); // イベント登録メソッド
    window.addEventListener("focus", handleVisibility); // イベント登録メソッド
    return () => {
      window.removeEventListener("online", handleVisibility); // イベント解除メソッド
      document.removeEventListener("visibilitychange", handleVisibility); // イベント解除メソッド
      window.removeEventListener("focus", handleVisibility); // イベント解除メソッド
    };
  }, []);

  return null;
}
