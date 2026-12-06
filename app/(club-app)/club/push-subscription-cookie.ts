// app/(club-app)/club/push-subscription-cookie.ts
// この端末の通知の受信登録のIDを、ログアウト時に削除するために覚えておくCookie

import "server-only";

import {
  cookies,//リクエストのCookieを読み書きする関数
} from "next/headers";

/** Cookieの名前。値は受信登録のID(秘匿情報ではないUUID)。 */
const PUSH_SUBSCRIPTION_COOKIE_NAME = "club-push-subscription";

/** Cookieの有効期間(秒)。1年。 */
const PUSH_SUBSCRIPTION_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * 受信登録のIDをCookieへ保存する。JavaScriptからは読めない。
 * @param subscriptionId 受信登録のID
 */
export async function writePushSubscriptionCookie(
  subscriptionId: string,
): Promise<void> {
  const cookieStore = await cookies(); // Cookieの入れ物を取得する関数
  cookieStore.set(PUSH_SUBSCRIPTION_COOKIE_NAME, subscriptionId, { // Cookie保存メソッド
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PUSH_SUBSCRIPTION_COOKIE_MAX_AGE,
  });
}

/**
 * Cookieに保存した受信登録のIDを読む。
 * @returns 受信登録のID、なければnull
 */
export async function readPushSubscriptionCookie(): Promise<string | null> {
  const cookieStore = await cookies(); // Cookieの入れ物を取得する関数
  return cookieStore.get(PUSH_SUBSCRIPTION_COOKIE_NAME)?.value ?? null; // Cookie取得メソッド
}

/**
 * 受信登録のIDのCookieを削除する。
 */
export async function clearPushSubscriptionCookie(): Promise<void> {
  const cookieStore = await cookies(); // Cookieの入れ物を取得する関数
  cookieStore.delete(PUSH_SUBSCRIPTION_COOKIE_NAME); // Cookie削除メソッド
}
