// app/(club-app)/club-legal/_components/LegalBackButton.tsx
// 規約類の画面から、前の画面へ戻るボタン。戻れる履歴があるときだけ表示する。

"use client";

import { useRouter } from "next/navigation"; // 画面遷移の操作を取得するhook
import { useSyncExternalStore } from "react"; // 外部の値(ブラウザの履歴)を読むhook

/** 履歴の変化は購読しない(ページ表示中に、履歴の数は変わらない)。 */
const subscribe = () => () => {}; // 購読の解除を返す何もしない関数

/**
 * 戻れる履歴があるかを返す(別タブで直接開いたときは、false)。サーバー側の描画では、false。
 * @returns 履歴があればtrue。
 */
function getCanGoBack(): boolean {
  return window.history.length > 1; // ブラウザの履歴の数
}

/**
 * 前の画面へ戻るボタン。別タブで開いたときは、戻る先がないので、何も表示しない。
 * @returns 戻るボタン。または、何も表示しない。
 */
export function LegalBackButton() {
  const router = useRouter(); // 画面遷移の操作
  const canGoBack = useSyncExternalStore(subscribe, getCanGoBack, () => false); // 履歴の有無

  if (!canGoBack) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => router.back()} // 前の画面へ戻る
      className="text-sm font-medium text-blue-700 underline"
    >
      ← 戻る
    </button>
  );
}
