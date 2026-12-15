// app/(club-app)/club/push-actions.ts
// 通知の受信登録の登録・確認・停止のServer Action(利用者はサーバー側のログイン情報で決める)

"use server";

import "server-only";

import {
  clearPushSubscriptionCookie,//受信登録IDのCookieを削除する関数
  writePushSubscriptionCookie,//受信登録IDをCookieへ保存する関数
} from "@/app/(club-app)/club/push-subscription-cookie";
import {
  checkPushSubscription,//この端末の登録が保存済みかを確認する関数
  registerPushSubscription,//受信登録を保存する関数
  removePushSubscription,//この端末の受信登録を削除する関数
  type PushSubscriptionServiceResult,//受信登録の操作結果の型
} from "@/src/application/club/push/push-subscription-service";

/**
 * 受信登録を保存する。保存できた場合だけ、ログアウト時の削除用にIDをCookieへ保存する。
 * @param rawSubscription ブラウザーのPushSubscription.toJSON()の値
 * @returns 成功か、失敗の分類
 */
export async function registerPushSubscriptionAction(
  rawSubscription: unknown,
): Promise<PushSubscriptionServiceResult> {
  const result = await registerPushSubscription(rawSubscription); // 保存する関数
  if (!result.ok) {
    return result;
  }
  await writePushSubscriptionCookie(result.subscriptionId); // Cookie保存の関数（削除用）
  return { ok: true };
}

/**
 * この端末のendpointが、保存済みかを確認する。確認できた場合はCookieも整える。
 * @param endpoint ブラウザーが持つ受信登録のendpoint
 * @returns 成功時は保存済みかどうか
 */
export async function checkPushSubscriptionAction(
  endpoint: unknown,
): Promise<PushSubscriptionServiceResult<{ registered: boolean }>> {
  const result = await checkPushSubscription(endpoint); // 確認する関数
  if (!result.ok) {
    return result;
  }
  if (result.subscriptionId) {
    await writePushSubscriptionCookie(result.subscriptionId); // Cookie保存の関数
  }
  return { ok: true, registered: result.subscriptionId !== null };
}

/**
 * この端末の通知を停止する(受信登録を削除する)。
 * @param endpoint ブラウザーが持つ受信登録のendpoint
 * @returns 成功か、失敗の分類
 */
export async function removePushSubscriptionAction(
  endpoint: unknown,
): Promise<PushSubscriptionServiceResult> {
  const result = await removePushSubscription(endpoint); // 削除する関数
  if (result.ok) {
    await clearPushSubscriptionCookie(); // Cookie削除の関数
  }
  return result;
}
