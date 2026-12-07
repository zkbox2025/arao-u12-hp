// app/(club-app)/club-login/ClearAppBadgeOnMount.tsx
// ログイン画面を開いたとき(ログアウト後など)に、前の利用者の未読バッジを消す(画面表示なし)

"use client";

import {
  useEffect,
} from "react";

import {
  applyAppBadge,//バッジを設定・消去する関数
} from "@/app/(club-app)/club/club-app-badge";

/**
 * ログアウト後に、前の利用者の数字がアイコンに残らないよう、バッジを消す。何も表示しない。
 */
export function ClearAppBadgeOnMount() {
  useEffect(() => { // 画面表示後に一度だけ消すhook
    void applyAppBadge(0); // バッジ消去の実行
  }, []);

  return null;
}
