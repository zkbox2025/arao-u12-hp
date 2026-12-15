// domain/club/push/push-device-setting.ts
// この端末・この利用者の「通知を使う/停止した」という意思を、ブラウザー保存(localStorage)へ読み書きする

/** この端末での、利用者ごとの通知の意思。ENABLED=有効にした、STOPPED=明示的に停止した。 */
export type PushDeviceSetting = "ENABLED" | "STOPPED";

/** localStorageの読み書きに必要な部分だけの型(テストで差し替えられる)。 */
export type PushDeviceStorage = Pick<Storage, "getItem" | "setItem">;

/** 保存キーの先頭。利用者ごとのキーは、この後ろに利用者のハッシュを付ける。 */
const STORAGE_PREFIX = "club-app:push:v1";

/**
 * 保存キーを作る。利用者ごとに分けるため、別アカウントへ設定が引き継がれない。
 * @param userKey 利用者を識別するハッシュ(生のユーザーIDは使わない)
 * @returns localStorageのキー
 */
export function buildPushDeviceSettingKey(userKey: string): string {
  return `${STORAGE_PREFIX}:${userKey}:setting`;
}

/**
 * 保存してある意思を読む（過去にアプリ上で通知を許可しているか停止にしているかを確認する）。未保存・壊れている・読めない場合はnull(自動復元しない側)。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @returns 保存された意思、またはnull
 */
export function readPushDeviceSetting(
  storage: PushDeviceStorage,
  userKey: string,
): PushDeviceSetting | null {
  try {
    const raw = storage.getItem(buildPushDeviceSettingKey(userKey)); // 保存値の取得メソッド / キーを作る関数
    return raw === "ENABLED" || raw === "STOPPED" ? raw : null;
  } catch {
    return null;
  }
}

/**
 * 意思を保存する。保存できなくてもアプリの利用は妨げない。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @param setting 保存する意思
 * @returns 保存できた場合はtrue
 */
export function writePushDeviceSetting(
  storage: PushDeviceStorage,
  userKey: string,
  setting: PushDeviceSetting,
): boolean {
  try {
    storage.setItem(buildPushDeviceSettingKey(userKey), setting); // 保存メソッド / キーを作る関数
    return true;
  } catch {
    return false;
  }
}

/**
 * 再ログイン・アプリ起動時に、受信登録を自動で復元してよいかを判定する。
 * 「有効にした」と記録がある利用者で、通知の許可が既にあり、端末に受信登録が残っている場合だけ。
 * @param setting 保存された意思
 * @param permission 通知の許可状態
 * @param hasSubscription 端末に受信登録が残っているか
 * @returns 復元してよい場合はtrue
 */
export function shouldRestorePushSubscription(
  setting: PushDeviceSetting | null,
  permission: NotificationPermission | null,
  hasSubscription: boolean,
): boolean {
  return setting === "ENABLED" && permission === "granted" && hasSubscription;
}
