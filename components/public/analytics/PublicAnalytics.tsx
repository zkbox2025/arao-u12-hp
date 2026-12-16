// components/public/analytics/PublicAnalytics.tsx
// 公開HP用の、GA4の制御と、解析への同意の表示(許可・拒否を同じ見た目で選べる)

"use client";

import { usePathname } from "next/navigation"; // 現在のパスを返すhook
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import {
  ANALYTICS_OPEN_SETTINGS_EVENT, // 設定を開くイベント名
  ANALYTICS_STATE_CHANGED_EVENT, // 除外などの変化を知らせるイベント名
  createBrowserAnalyticsEnvironment, // 実際のブラウザー機能を作る関数
} from "@/lib/analytics/analytics-browser"; // 実際のブラウザー機能
import type {
  AnalyticsRuntimeConfig, // 計測の設定の型
} from "@/lib/analytics/analytics-config";
import type {
  AnalyticsConsentChoice, // 同意の選択の型
} from "@/lib/analytics/analytics-consent";
import {
  ANALYTICS_EXCLUDE_QUERY_KEY, // 除外の切り替えのクエリ名
  createAnalyticsController, // GA4の制御を作る関数
} from "@/lib/analytics/analytics-controller";
import {
  TOP_OPENING_DONE_EVENT, // ロゴオープニングの終了イベント名
  isTopOpeningPlaying, // ロゴオープニングを再生中かを返す関数
} from "@/lib/top-opening/top-opening-state";

/** GA4の制御の入力。 */
type Props = {
  config: AnalyticsRuntimeConfig; // サーバーが条件を確認した、計測の設定
};

/** 許可・拒否の両方に使う、同じ見た目のボタンのクラス。 */
const CHOICE_BUTTON_CLASS =
  "min-h-11 flex-1 rounded-full border border-green-700 bg-white px-5 py-2.5 text-sm font-bold text-green-800 transition hover:bg-green-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700";

/**
 * ロゴオープニングの終了を購読する(useSyncExternalStore用)。
 * @param onChange 変化を知らせる関数。
 * @returns 購読の解除関数。
 */
function subscribeOpening(onChange: () => void): () => void {
  window.addEventListener(TOP_OPENING_DONE_EVENT, onChange); // イベント登録メソッド
  return () => window.removeEventListener(TOP_OPENING_DONE_EVENT, onChange);
}

/**
 * ロゴオープニングが終わっている(または再生しない)かを返す。
 * @returns 演出を妨げない状態ならtrue。
 */
function getOpeningDone(): boolean {
  return !isTopOpeningPlaying(); // ロゴオープニングを再生中かを返す関数
}

/**
 * GA4の制御と同意の表示。計測の条件(ホスト・除外・同意・許可ページ)は、制御側が判定する。
 * 画面から取り除かれる(公開ページの外へ移る)と、計測を止める。
 * @param props 計測の設定。
 * @returns 同意の表示(必要なときだけ)。
 */
export function PublicAnalytics({ config }: Props) {
  const pathname = usePathname(); // 現在のパス
  const [controller] = useState(() =>
    createAnalyticsController(createBrowserAnalyticsEnvironment(config)),
  ); // GA4の制御(サーバー描画中は、ブラウザー機能を呼ばない)
  const [panelOpen, setPanelOpen] = useState(false); // フッターから設定を開いたか

  const ready = useSyncExternalStore(
    controller.subscribe,
    controller.isEligible,
    () => false,
  ); // 許可ホストで、除外されていないか(サーバー描画ではfalse)
  const status = useSyncExternalStore(
    controller.subscribe,
    controller.getStatus,
    () => "denied" as const,
  ); // 同意の状態(サーバー描画では表示しない)
  const openingDone = useSyncExternalStore(subscribeOpening, getOpeningDone, () => false); // ロゴオープニングが終わったか

  useEffect(() => { // 除外の切り替えを反映し、公開ページから離れるときに計測を止めるhook
    try {
      if (controller.applyExclusionQuery()) {
        const url = new URL(window.location.href); // 現在のURL
        url.searchParams.delete(ANALYTICS_EXCLUDE_QUERY_KEY); // 切り替え用のクエリを消す
        window.history.replaceState(window.history.state, "", url.toString()); // 履歴を増やさずURLを更新する
        window.dispatchEvent(new Event(ANALYTICS_STATE_CHANGED_EVENT)); // フッターの設定ボタンの表示を更新する
      }
    } catch {
      // 準備に失敗しても、ページには影響させない
    }

    return () => controller.suspend(); // 公開ページの外へ移るとき、読み込み済みのタグも止める
  }, [controller]);

  useEffect(() => { // ページの表示・遷移を、制御へ知らせるhook
    try {
      controller.pageChanged(pathname);
    } catch {
      // 計測の失敗は、ページに影響させない
    }
  }, [controller, pathname]);

  useEffect(() => { // フッターの「アクセス解析の設定」からの要求を受けるhook
    const handleOpen = () => setPanelOpen(true); // 設定を開く処理関数
    window.addEventListener(ANALYTICS_OPEN_SETTINGS_EVENT, handleOpen);
    return () => window.removeEventListener(ANALYTICS_OPEN_SETTINGS_EVENT, handleOpen);
  }, []);

  const choose = useCallback(
    (choice: AnalyticsConsentChoice) => { // 選択を保存して反映する関数
      try {
        controller.setConsent(choice);
      } catch {
        // 保存・送信の失敗は、ページに影響させない
      }
      setPanelOpen(false);
    },
    [controller],
  );

  const unset = status === "unset"; // 未選択か
  if (!ready || !openingDone || (!unset && !panelOpen)) {
    return null; // 対象外のホスト・除外中・演出中・選択済みで設定を開いていないときは、何も出さない
  }

  const statusLabel =
    status === "granted" ? "現在: 許可しています" : status === "denied" ? "現在: 許可していません" : ""; // 現在の選択

  return (
    <section
      aria-labelledby="analytics-consent-title"
      className="fixed inset-x-0 bottom-0 z-8000 p-3 sm:p-4"
    >
      <div className="mx-auto max-w-3xl rounded-lg border border-neutral-300 bg-white p-4 text-neutral-800 shadow-xl">
        <h2 id="analytics-consent-title" className="text-sm font-black">
          アクセス解析について
        </h2>
        <p className="mt-2 text-xs leading-6 sm:text-sm">
          ホームページの改善のため、Googleアナリティクスで、閲覧したページと訪問のきっかけを集計してもよろしいですか。
          許可すると、解析用のCookieを使います。氏名・連絡先・入力内容は、送りません。
          選択しなくても、閲覧と申し込みはできます。選択は6か月間保存され、フッターの「アクセス解析の設定」からいつでも変えられます。
        </p>
        {statusLabel ? <p className="mt-1 text-xs font-bold text-neutral-600">{statusLabel}</p> : null}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button type="button" className={CHOICE_BUTTON_CLASS} onClick={() => choose("granted")}>
            許可する
          </button>
          <button type="button" className={CHOICE_BUTTON_CLASS} onClick={() => choose("denied")}>
            許可しない
          </button>
          {!unset ? (
            <button type="button" className={CHOICE_BUTTON_CLASS} onClick={() => setPanelOpen(false)}>
              閉じる
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
