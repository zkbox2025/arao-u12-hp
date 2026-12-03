// domain/club/account/add-to-home-screen.ts
// 「ホーム画面に追加」の案内を、いつ表示するかの判定と、ブラウザー保存（localStorage）の読み書き

/** 案内の状態。PENDING=未選択、DEFERRED=あとで、DISMISSED=今後表示しない。 */
export type AddToHomeScreenStatus =
  | "PENDING"
  | "DEFERRED"
  | "DISMISSED";

/** localStorageの読み書きに必要な部分だけの型（テストで差し替えられる）。 */
export type AddToHomeScreenStorage = Pick<
  Storage,
  "getItem" | "setItem"
>;

/** 保存キーの先頭。利用者ごとのキーは、この後ろに利用者のハッシュを付ける。 */
const STORAGE_PREFIX = "club-app:add-to-home-screen:v1";

/**
 * ログイン状態の保存キーの種類。
 */
type StorageKind = "status" | "shown";

/**
 * 保存キーを作る。クラブごとには分けず、利用者ごとに分ける。
 * @param userKey 利用者を識別するハッシュ（生のユーザーIDは使わない）
 * @param kind status=案内の状態、shown=最後に表示したログインの印
 * @returns localStorageのキー
 */
export function buildAddToHomeScreenStorageKey(
  userKey: string,
  kind: StorageKind,
): string {
  return `${STORAGE_PREFIX}:${userKey}:${kind}`;
}

/**
 * 保存してあるstatusを読む。保存がない・壊れている・読めない場合はPENDING。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @returns 案内の状態
 */
export function readAddToHomeScreenStatus(
  storage: AddToHomeScreenStorage,
  userKey: string,
): AddToHomeScreenStatus {
  try {
    const raw = storage.getItem( // 保存ステータスをキーを引数として取得するメソッド
      buildAddToHomeScreenStorageKey(userKey, "status"), // キーを作る関数
    );
    if (raw === null) {
      return "PENDING";
    }
    const parsed: unknown = JSON.parse(raw); // JSON解析の標準関数 / 未検証値の型
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "status" in parsed &&
      (parsed.status === "DEFERRED" ||
        parsed.status === "DISMISSED")
    ) {
      return parsed.status;
    }
    return "PENDING";
  } catch {
    return "PENDING";
  }
}

/**
 * statusを保存する。DISMISSEDのときだけ、記録用の日時（dismissedAt）を付ける。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @param status 保存する状態
 * @param now 日時の記録用（省略時は現在）
 * @returns 保存できたらtrue。保存領域が使えない場合はfalse
 */
export function writeAddToHomeScreenStatus(
  storage: AddToHomeScreenStorage,
  userKey: string,
  status: AddToHomeScreenStatus,
  now: Date = new Date(),
): boolean {
  try {
    const value =
      status === "DISMISSED"
        ? { status, dismissedAt: now.toISOString() } // 日時を文字列にするメソッド
        : { status };
    storage.setItem( // 保存するメソッド
      buildAddToHomeScreenStorageKey(userKey, "status"), // キーを作る関数
      JSON.stringify(value), // 値であるステータスをJSON文字列化する標準関数
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * ユーザーごとのキーに対応する保存値（ログイン時に案内を表示したかを識別する値）を取得する。
 * 保存値がない場合、または読み取りに失敗した場合は null を返す。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @returns ログインの印、またはnull
 */
export function readLastShownLoginKey(
  storage: AddToHomeScreenStorage,
  userKey: string,
): string | null {
  try {
    return storage.getItem( // 保存値（ログイン時に案内を表示したかを識別する値）をキーを引数として取得するメソッド
      buildAddToHomeScreenStorageKey(userKey, "shown"), // キーを作る関数
    );
  } catch {
    return null;
  }
}

/**
 * 今回のログイン時に案内を表示したかを識別する値を保存する（statusとは別に管理）。
 * @param storage 保存先
 * @param userKey 利用者を識別するハッシュ
 * @param loginKey 今回のログインを識別するハッシュ
 * @returns 保存できたらtrue
 */
export function writeLastShownLoginKey(
  storage: AddToHomeScreenStorage,
  userKey: string,
  loginKey: string,
): boolean {
  try {
    storage.setItem( // 保存するメソッド
      buildAddToHomeScreenStorageKey(userKey, "shown"), // キーを作る関数
      loginKey,
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * 案内を表示するかを判定する。
 * 非表示にしていない（DISMISSED以外）で、今回のログインでまだ表示していない場合だけ表示する。
 * @param status 保存してある案内の状態
 * @param lastShownLoginKey 最後に表示したログインの印
 * @param currentLoginKey 今回のログインの印
 * @returns 表示するならtrue
 */
export function shouldShowAddToHomeScreen(
  status: AddToHomeScreenStatus,
  lastShownLoginKey: string | null,
  currentLoginKey: string,
): boolean {
  if (status === "DISMISSED") {
    return false;
  }
  return lastShownLoginKey !== currentLoginKey;//最後に表示した際の識別キーと今のキーが違うならログインしなおしたということで表示する
}
