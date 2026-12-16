// lib/analytics/analytics-config.ts
// 公開HPのGA4を読み込んでよいかを、環境変数から判定する(サーバー側で呼ぶ。既定は無効)

/** 【追加】GA4の測定ID(G-から始まる)の形式。 */
const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{6,12}$/;

/** 【追加】どの設定でも計測しないホスト(開発・LAN・一時トンネル)。許可ホストに誤って書かれても除外する。 */
const BLOCKED_HOST_PATTERNS: readonly RegExp[] = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /\.local$/i,
  /\.trycloudflare\.com$/i,
  /\.ngrok(-free)?\.(app|dev|io)$/i,
  /\.vercel\.app$/i,
];

/**
 * 【追加】画面側(クライアント)へ渡す、計測の設定。測定IDと許可ホストは公開してよい値。
 */
export type AnalyticsRuntimeConfig = {
  measurementId: string; // GA4の測定ID(G-から始まる)
  allowedHosts: readonly string[]; // 計測を許可する本番ホスト名
};

/**
 * 【追加】環境変数から、計測の設定を作る。条件が1つでも欠けるときは null(計測しない)。
 * 条件: 明示的に有効 / 測定IDあり / Vercelの本番環境 / 許可ホストが1つ以上。
 * NODE_ENVだけでは判定しない(Previewも production としてビルドされるため)。
 * @param env process.env 相当の環境変数。
 * @returns 計測の設定。無効なら null。
 */
export function resolveAnalyticsConfig(
  env: Readonly<Record<string, string | undefined>>,
): AnalyticsRuntimeConfig | null {
  if (env.ANALYTICS_GA4_ENABLED?.trim() !== "true") {
    return null; // 明示的に有効にしない限り、無効
  }

  if (env.VERCEL_ENV !== "production") {
    return null; // Preview・開発・Vercel以外では、無効
  }

  const measurementId = env.ANALYTICS_GA4_MEASUREMENT_ID?.trim() ?? ""; // 測定ID
  if (!MEASUREMENT_ID_PATTERN.test(measurementId)) {
    return null; // 測定IDがない・形式が違う
  }

  const allowedHosts = (env.ANALYTICS_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter((host) => host.length > 0 && !isBlockedAnalyticsHost(host)); // 除外対象のホストは取り除く

  if (allowedHosts.length === 0) {
    return null; // 許可ホストがない
  }

  return { measurementId, allowedHosts };
}

/**
 * 【追加】開発・LAN・一時トンネルなどの、計測してはいけないホストかを返す。
 * @param hostname ホスト名(ポートを含まない)。
 * @returns 除外対象ならtrue。
 */
export function isBlockedAnalyticsHost(hostname: string): boolean {
  return BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
}

/**
 * 【追加】現在のホストが、計測を許可したホストかを返す(ブラウザー側で呼ぶ)。
 * @param hostname 現在のホスト名(ポートを含まない)。
 * @param config 計測の設定。
 * @returns 許可されていればtrue。
 */
export function isAllowedAnalyticsHost(
  hostname: string,
  config: AnalyticsRuntimeConfig,
): boolean {
  const normalized = hostname.toLowerCase(); // 大文字小文字を区別しない
  return (
    !isBlockedAnalyticsHost(normalized) &&
    config.allowedHosts.includes(normalized)
  );
}
