// domain/club/push/push-notice.ts
// 「クラブからの更新通知を受け取る」案内の帯を、いつ表示するかの判定と、ブラウザー保存(localStorage)の読み書き

import type {
  PushDeviceSetting,//この端末での通知の意思の型
} from "@/domain/club/push/push-device-setting";

/** 案内の状態。PENDING=未選択、DEFERRED=あとで、DISMISSED=今後表示しない。 */
export type PushNoticeStatus = "PENDING" | "DEFERRED" | "DISMISSED";

/** localStorageの読み書きに必要な部分だけの型(テストで差し替えられる)。 */
export type PushNoticeStorage = Pick<Storage, "getItem" | "setItem">;

/** 保存キーの先頭。利用者ごとのキーは、この後ろに利用者のハッシュを付ける。 */
const STORAGE_PREFIX = "club-app:push-notice:v1";

/**
 * 保存キーの種類。
 */
type StorageKind = "status" | "shown";

/**
 * 保存キーを作る。利用者ごとに分け、別アカウントへ引き継がない。
 * @param userKey 利用者を識別するハッシュ
 * @param kind status=案内の状態、shown=最後に表示したログインの印
 * @returns localStorageのキー
 */
export function buildPushNoticeStorageKey(
  userKey: string,
  kind: StorageKind,
): string {
  return `${STORAGE_PREFIX}:${userKey}:${kind}`;
}

/**
 * 保存してあるstatusを読む。未保存・壊れている・読めない場合はPENDING。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @returns 案内の状態
 */
export function readPushNoticeStatus(
  storage: PushNoticeStorage,
  userKey: string,
): PushNoticeStatus {
  try {
    const raw = storage.getItem(buildPushNoticeStorageKey(userKey, "status")); // 保存値の取得メソッド / キーを作る関数
    return raw === "DEFERRED" || raw === "DISMISSED" ? raw : "PENDING";
  } catch {
    return "PENDING";
  }
}

/**
 * statusを保存する。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @param status 保存する状態
 * @returns 保存できたらtrue
 */
export function writePushNoticeStatus(
  storage: PushNoticeStorage,
  userKey: string,
  status: PushNoticeStatus,
): boolean {
  try {
    storage.setItem(buildPushNoticeStorageKey(userKey, "status"), status); // 保存メソッド / キーを作る関数
    return true;
  } catch {
    return false;
  }
}

/**
 * 最後に表示したログインの印を読む。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @returns ログインの印、またはnull
 */
export function readPushNoticeLastShownLoginKey(
  storage: PushNoticeStorage,
  userKey: string,
): string | null {
  try {
    return storage.getItem(buildPushNoticeStorageKey(userKey, "shown")); // 保存値の取得メソッド / キーを作る関数
  } catch {
    return null;
  }
}

/**
 * 今回のログインで表示した印を保存する。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @param loginKey 今回のログインの印
 * @returns 保存できたらtrue
 */
export function writePushNoticeLastShownLoginKey(
  storage: PushNoticeStorage,
  userKey: string,
  loginKey: string,
): boolean {
  try {
    storage.setItem(buildPushNoticeStorageKey(userKey, "shown"), loginKey); // 保存メソッド / キーを作る関数
    return true;
  } catch {
    return false;
  }
}

/**
 * 案内の帯の判定に使う、この端末の状況の型。
 */
export type PushNoticeContext = {
  isStandalone: boolean; // ホーム画面のアプリとして開いているか
  isIos: boolean; // iPhone・iPadか
  pushSupported: boolean; // 通知(Push)に必要なAPIが使えるか
  permission: NotificationPermission | null; // 通知の許可状態(不明はnull)
  setting: PushDeviceSetting | null; // この端末・この利用者の通知の意思
  status: PushNoticeStatus; // 案内の状態
  lastShownLoginKey: string | null; // 最後に表示したログインの印
  currentLoginKey: string; // 今回のログインの印
};

/**
 * 通知の案内の帯を表示するかを判定する。
 * - iPhoneの通常のブラウザーでは、通知を使えないため出さない(先にホーム画面への追加を案内する)。
 * - 通知が使えない端末、許可が拒否されている端末、既に有効・停止にした端末には出さない。
 * - 「今後表示しない」は出さない。「あとで」は、同じログインの間は出さない。
 * @param context この端末の状況
 * @returns 表示するならtrue
 */
export function shouldShowPushNotice(context: PushNoticeContext): boolean {
  if (context.isIos && !context.isStandalone) {
    return false;
  }
  if (!context.pushSupported || context.permission === "denied") {
    return false;
  }
  if (context.setting !== null) {
    return false;
  }
  if (context.status === "DISMISSED") {
    return false;
  }
  return context.lastShownLoginKey !== context.currentLoginKey;
}
