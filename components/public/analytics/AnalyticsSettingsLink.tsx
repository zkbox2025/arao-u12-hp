// components/public/analytics/AnalyticsSettingsLink.tsx
// 公開HPのフッターに置く、「アクセス解析の設定」(同意の変更・撤回を開く)ボタン

"use client";

import { useSyncExternalStore } from "react";

import {
  ANALYTICS_OPEN_SETTINGS_EVENT, // 設定を開くイベント名
  ANALYTICS_STATE_CHANGED_EVENT, // 除外などの変化を知らせるイベント名
} from "@/lib/analytics/analytics-browser"; // 実際のブラウザー機能
import {
  isAllowedAnalyticsHost, // 計測を許可したホストかを返す関数
  type AnalyticsRuntimeConfig, // 計測の設定の型
} from "@/lib/analytics/analytics-config";
import {
  ANALYTICS_EXCLUDE_STORAGE_KEY, // 除外の保存キー
} from "@/lib/analytics/analytics-controller";

/** 設定ボタンの入力。 */
type Props = {
  config: AnalyticsRuntimeConfig; // 計測の設定
};

/**
 * 除外などの変化を購読する(useSyncExternalStore用)。
 * @param onChange 変化を知らせる関数。
 * @returns 購読の解除関数。
 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener(ANALYTICS_STATE_CHANGED_EVENT, onChange); // イベント登録メソッド
  return () => window.removeEventListener(ANALYTICS_STATE_CHANGED_EVENT, onChange);
}

/**
 * 計測の対象になる環境(許可ホストで、除外されていない)でだけ、設定ボタンを出す。
 * @param props 計測の設定。
 * @returns 設定ボタン。対象外の環境では何も出さない。
 */
export function AnalyticsSettingsLink({ config }: Props) {
  const visible = useSyncExternalStore(
    subscribe,
    () => { // 表示の可否を、ブラウザーの状態から求める関数
      let excluded = false; // この端末が除外されているか
      try {
        excluded = window.localStorage.getItem(ANALYTICS_EXCLUDE_STORAGE_KEY) === "1";
      } catch {
        excluded = false;
      }
      return isAllowedAnalyticsHost(window.location.hostname, config) && !excluded;
    },
    () => false,
  ); // 表示するか(サーバー描画では出さない)

  if (!visible) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(ANALYTICS_OPEN_SETTINGS_EVENT))} // 設定を開く
      className="text-neutral-700 underline-offset-4 hover:text-green-800 hover:underline"
    >
      アクセス解析の設定
    </button>
  );
}
