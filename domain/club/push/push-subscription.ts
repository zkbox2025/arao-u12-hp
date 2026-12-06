// domain/club/push/push-subscription.ts
// Web Push(スマホへの通知)の受信登録の入力検証と、ブラウザー用の鍵変換

/** ブラウザーから受け取る受信登録の検証済みの値。 */
export type PushSubscriptionInput = {
  endpoint: string; // プッシュサービスが発行した送信先URL
  p256dh: string; // 通知の暗号化に使う公開鍵(base64url)
  auth: string; // 通知の暗号化に使う認証シークレット(base64url)
};

/** 受信登録の入力検証の結果。理由には入力値を含めない。 */
export type PushSubscriptionValidationResult =
  | { ok: true; value: PushSubscriptionInput }
  | { ok: false };

/** endpointの最大長。 */
const MAX_ENDPOINT_LENGTH = 2048;

/** 鍵1つの最大長。 */
const MAX_KEY_LENGTH = 256;

/** base64urlの文字だけで構成されているかを確認する正規表現。 */
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

/**
 * 送信を許可するプッシュサービスのホスト名(完全一致)。
 * 利用者が入力したURLへサーバーから通信する(SSRF)ことを防ぐため、既知のサービスに限る。
 */
const ALLOWED_PUSH_HOSTS: readonly string[] = [
  "fcm.googleapis.com", // Android・Chrome
  "android.googleapis.com", // 旧Chrome
  "updates.push.services.mozilla.com", // Firefox
  "web.push.apple.com", // Safari・iPhone
];

/** 送信を許可するプッシュサービスのホスト名の末尾(サブドメイン付きのもの)。 */
const ALLOWED_PUSH_HOST_SUFFIXES: readonly string[] = [
  ".push.apple.com", // Apple
  ".push.services.mozilla.com", // Firefox
  ".notify.windows.com", // Edge・Windows
];

/**
 * endpointが、許可したプッシュサービスのhttpsのURLかを判定する。
 * @param endpoint 検証するURL文字列
 * @returns 許可できる場合はtrue
 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (endpoint.length === 0 || endpoint.length > MAX_ENDPOINT_LENGTH) {
    return false;
  }
  let url: URL; // 解析したURL
  try {
    url = new URL(endpoint); // URL解析の標準クラス
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    return false;
  }
  if (url.port !== "" && url.port !== "443") {
    return false;
  }
  const host = url.hostname.toLowerCase(); // ホスト名(小文字)
  return (
    ALLOWED_PUSH_HOSTS.includes(host) ||
    ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix)) // 末尾一致の判定
  );
}

/**
 * 鍵の文字列が、長さと文字の条件を満たすかを判定する。
 * @param value 検証する鍵
 * @returns 条件を満たす場合はtrue
 */
function isValidKey(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_KEY_LENGTH &&
    BASE64URL_PATTERN.test(value)
  );
}

/**
 * ブラウザーのPushSubscription.toJSON()の値を検証する。
 * @param raw クライアントから受け取った未検証の値
 * @returns 検証済みの値、または失敗
 */
export function validatePushSubscriptionInput(
  raw: unknown,
): PushSubscriptionValidationResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false };
  }
  const record = raw as Record<string, unknown>; // 型アサーション: 未検証のオブジェクト
  const keys = record.keys; // 鍵の入れ物
  if (typeof keys !== "object" || keys === null) {
    return { ok: false };
  }
  const keyRecord = keys as Record<string, unknown>; // 型アサーション: 未検証の鍵
  const endpoint = record.endpoint; // 送信先URL
  if (typeof endpoint !== "string" || !isAllowedPushEndpoint(endpoint)) {
    return { ok: false };
  }
  if (!isValidKey(keyRecord.p256dh) || !isValidKey(keyRecord.auth)) {
    return { ok: false };
  }
  return {
    ok: true,
    value: {
      endpoint,
      p256dh: keyRecord.p256dh,
      auth: keyRecord.auth,
    },
  };
}

/**
 * VAPID公開鍵(base64url)を、pushManager.subscribeに渡すバイト列へ変換する。
 * @param base64Url VAPID公開鍵
 * @returns バイト列
 */
export function vapidPublicKeyToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4); // 不足分のパディング
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/"); // base64へ変換
  const binary = atob(base64); // base64の復号(標準関数)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length)); // バイト列
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index); // 文字コードの取得メソッド
  }
  return bytes;
}
