// app/(club-app)/club/[clubSlug]/_components/PushSubscriptionRestorer.tsx
// 再ログイン・アプリ起動時に、以前有効にした端末の受信登録を、ログイン中の利用者へ静かに復元する(画面は出さない)

"use client";

import {
  useEffect,
} from "react";

import {
  checkPushSubscriptionAction,//この端末の登録がサーバーに保存済みかを確認するServer Action
  registerPushSubscriptionAction,//受信登録をサーバーへ保存するServer Action
} from "@/app/(club-app)/club/push-actions";
import {
  readPushDeviceSetting,//この端末・利用者の通知の意思を読む関数
  shouldRestorePushSubscription,//自動復元してよいかを判定する関数
} from "@/domain/club/push/push-device-setting";

/**
 * 復元ComponentのPropsの型。
 */
type Props = {
  userKey: string; // 利用者ごとの印(ハッシュ)
};

/**
 * 受信登録の自動復元を行うComponent。何も表示しない。ログアウト時に削除するために復元するため。
 * 許可の確認画面は出さない。「停止」した端末、別の利用者が有効にした端末では何もしない。
 * @param props.userKey 利用者ごとの印
 */
export function PushSubscriptionRestorer({ userKey }: Props) {
  useEffect(() => { // 画面表示後に一度だけ復元を試すhook
    let cancelled = false; // 画面を離れた場合に中断する印
    /** 復元を試す。失敗しても利用は妨げず、次回の起動時にもう一度試す。 */
    async function restore() { // 復元の処理関数
      try {
        if (
          !("serviceWorker" in navigator) ||
          !("PushManager" in window) ||
          !("Notification" in window)
        ) {
          return;
        }
        const setting = readPushDeviceSetting(window.localStorage, userKey); // 意思を読む関数
        if (setting !== "ENABLED") {
          return;
        }
        const registration = await navigator.serviceWorker.getRegistration("/club/"); // SWの取得
        const subscription = registration
          ? await registration.pushManager.getSubscription() // 既存の受信登録の取得
          : null;
        if (
          cancelled ||
          !subscription ||
          !shouldRestorePushSubscription(setting, Notification.permission, true) // 判定関数
        ) {
          return;
        }
        const check = await checkPushSubscriptionAction(subscription.endpoint); // サーバー保存の確認
        if (check.ok && check.registered) {
          return; // 既にこの利用者へ登録済み
        }
        if (check.ok || check.reason === "FAILED") {
          await registerPushSubscriptionAction(subscription.toJSON()); // 保存し直す(上書き)
        }
      } catch {
        // 保存領域・通信の失敗は無視する。
      }
    }
    void restore(); // 復元の実行
    return () => {
      cancelled = true;
    };
  }, [userKey]);

  return null;
}
