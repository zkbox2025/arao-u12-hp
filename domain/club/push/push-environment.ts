// domain/club/push/push-environment.ts
// 通知の設定画面で、端末の種類と状態から「いま何を案内するか」を決める純粋関数

/** 端末の種類。ホーム画面追加の要否と案内文の出し分けに使う。 */
export type PushPlatform = "ios" | "android" | "other";

/** ブラウザーから読み取った、通知に関する環境。 */
export type PushEnvironment = {
  platform: PushPlatform; // 端末の種類
  isStandalone: boolean; // ホーム画面のアプリとして開いているか(現在の表示モード)
  isSecureContext: boolean; // HTTPS(またはlocalhost)か
  hasServiceWorker: boolean; // Service Workerが使えるか
  hasPushManager: boolean; // Push APIが使えるか
  hasNotification: boolean; // Notification APIが使えるか
  permission: NotificationPermission | null; // 通知の許可状態(使えない場合はnull)
  hasPublicKey: boolean; // サーバー側にVAPID公開鍵が設定されているか
};

/** 設定画面が案内する状態。 */
export type PushAvailability =
  | "UNSUPPORTED" // この環境では設定できない
  | "NEEDS_HOME_SCREEN" // iPhoneで、ホーム画面のアプリから開く必要がある
  | "DENIED" // 端末側で通知が拒否されている
  | "AVAILABLE"; // 設定できる(許可は未確認か、許可済み)

/**
 * ユーザーエージェントの情報から、端末の種類を判定する。
 * @param userAgent navigator.userAgent
 * @param platform navigator.platform
 * @param maxTouchPoints navigator.maxTouchPoints
 * @returns 端末の種類
 */
export function detectPushPlatform(
  userAgent: string,
  platform: string,
  maxTouchPoints: number,
): PushPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return "ios";
  }
  // iPadOSは「Macintosh」を名乗るため、タッチ操作の有無で見分ける。
  if (platform === "MacIntel" && maxTouchPoints > 1) {
    return "ios";
  }
  if (/Android/i.test(userAgent)) {
    return "android";
  }
  return "other";
}

/**
 * 環境から、設定画面で案内する状態を決める。
 * iPhoneの「ホーム画面から開く」条件は、iPhone以外へ要求しない。
 * @param environment ブラウザーから読み取った環境
 * @returns 案内する状態
 */
export function decidePushAvailability(
  environment: PushEnvironment,
): PushAvailability {
  if (environment.platform === "ios" && !environment.isStandalone) {
    return "NEEDS_HOME_SCREEN";
  }
  const supported =
    environment.hasPublicKey &&
    environment.isSecureContext &&
    environment.hasServiceWorker &&
    environment.hasPushManager &&
    environment.hasNotification;
  if (!supported) {
    return "UNSUPPORTED";
  }
  if (environment.permission === "denied") {
    return "DENIED";
  }
  return "AVAILABLE";
}
