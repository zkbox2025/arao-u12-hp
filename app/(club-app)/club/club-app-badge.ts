// app/(club-app)/club/club-app-badge.ts
// ブラウザーのBadging APIで、ホーム画面のアイコンの数字を設定・消去する(画面側から使う)

/** バッジのAPIを持つnavigatorの型。未対応の端末ではメソッドがない。 */
type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * アイコンのバッジを設定する。0以下は消去する。未対応の端末では何もしない。
 * @param count 未読の数
 */
export async function applyAppBadge(count: number): Promise<void> {
  try {
    const nav = navigator as BadgeNavigator; // バッジAPI付きの型へ見なす型アサーション
    if (count > 0 && typeof nav.setAppBadge === "function") {
      await nav.setAppBadge(count); // バッジ設定メソッド
      return;
    }
    if (typeof nav.clearAppBadge === "function") {
      await nav.clearAppBadge(); // バッジ消去メソッド
    }
  } catch {
    // 未対応・拒否された場合は何もしない(アプリの利用は妨げない)。
  }
}

/**
 * サーバーから未読数を取得して、バッジへ反映する。
 * ログイン期限切れ(401)など取得できない場合は、バッジを変えない。
 */
export async function syncAppBadge(): Promise<void> {
  try {
    const response = await fetch("/club/unread-badge", { // 通信の標準関数
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) {
      return;
    }
    const body: unknown = await response.json(); // JSON読み取りメソッド / 未検証値の型
    if (
      typeof body === "object" &&
      body !== null &&
      "count" in body &&
      typeof body.count === "number"
    ) {
      await applyAppBadge(body.count); // バッジへ反映する関数
    }
  } catch {
    // 通信失敗時は変えない。
  }
}
