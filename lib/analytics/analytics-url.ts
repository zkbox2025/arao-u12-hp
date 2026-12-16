// lib/analytics/analytics-url.ts
// GA4へ送るURLと参照元を、安全な値に整える(クエリ・ハッシュ・動的IDを送らない)

/**
 * 【追加】承認済みのUTMの組み合わせ(募集の専用URL)。この5つに完全一致するときだけ、UTMを残す。
 * 値を変えるときは、docs/runbooks/public-analytics.md の専用URL一覧も更新する。
 */
export const APPROVED_UTM_SETS: readonly Readonly<{
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
}>[] = [
  { utm_source: "instagram", utm_medium: "social", utm_campaign: "recruitment", utm_content: "bio" },
  { utm_source: "instagram", utm_medium: "social", utm_campaign: "recruitment", utm_content: "story" },
  { utm_source: "line", utm_medium: "social", utm_campaign: "recruitment", utm_content: "invitation" },
  { utm_source: "flyer", utm_medium: "qr", utm_campaign: "recruitment", utm_content: "print" },
  { utm_source: "tournament", utm_medium: "qr", utm_campaign: "recruitment", utm_content: "program" },
];

/** 【追加】UTMのパラメーター名(この順に付ける)。 */
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"] as const;

/**
 * 【追加】URLのクエリから、承認済みのUTMだけを取り出す。4つがそろい、承認済みの組み合わせに一致するときだけ。
 * @param search クエリ文字列("?"付きでもよい)。
 * @returns 承認済みのUTM。なければ null。
 */
export function extractApprovedUtm(search: string): Readonly<Record<(typeof UTM_KEYS)[number], string>> | null {
  const params = new URLSearchParams(search); // クエリの解析
  const found = APPROVED_UTM_SETS.find((set) =>
    UTM_KEYS.every((key) => params.getAll(key).length === 1 && params.get(key) === set[key]),
  ); // 4つとも完全一致する承認済みの組み合わせ
  return found ?? null;
}

/**
 * 【追加】GA4へ送るページのURL(page_location)を作る。クエリは承認済みUTMだけ、ハッシュは付けない。
 * @param origin 現在のオリジン(例: https://example.com)。
 * @param safePath 送信用のパス(resolveAnalyticsPageの結果)。
 * @param search 現在のクエリ文字列。
 * @returns 送信用のURL。
 */
export function buildSafePageLocation(origin: string, safePath: string, search: string): string {
  const utm = extractApprovedUtm(search); // 承認済みのUTM
  if (!utm) {
    return `${origin}${safePath}`;
  }
  const query = new URLSearchParams(); // 承認済みの値だけで作り直すクエリ
  for (const key of UTM_KEYS) {
    query.set(key, utm[key]);
  }
  return `${origin}${safePath}?${query.toString()}`;
}

/**
 * 【追加】GA4へ送る参照元(page_referrer)を作る。外部は、オリジンだけ。
 * 同じサイト内からの移動は、直前に計測した安全なURL(前のページ)を使う。分からないときは空文字。
 * @param referrer ブラウザーの document.referrer。
 * @param currentOrigin 現在のオリジン。
 * @param previousSafeLocation 直前に計測した、安全なURL(なければ null)。
 * @returns 送信用の参照元。分からないときは空文字。
 */
export function buildSafeReferrer(
  referrer: string,
  currentOrigin: string,
  previousSafeLocation: string | null,
): string {
  if (previousSafeLocation) {
    return previousSafeLocation; // サイト内の移動は、直前の安全なURL
  }
  if (!referrer) {
    return "";
  }
  try {
    const url = new URL(referrer); // 参照元の解析
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "";
    }
    if (url.origin === currentOrigin) {
      return ""; // 計測対象外のサイト内ページからの場合は、自サイトを参照元にしない
    }
    return `${url.origin}/`; // 外部は、オリジンだけ(パス・クエリ・ハッシュを捨てる)
  } catch {
    return "";
  }
}

/**
 * 【追加】承認済みのUTMだけを、クエリ文字列にする(リダイレクトで、UTMを引き継ぐために使う)。
 * @param search 元のクエリ文字列。
 * @returns "utm_source=…&…" 形式。承認済みでなければ空文字。
 */
export function buildApprovedUtmQuery(search: string): string {
  const utm = extractApprovedUtm(search); // 承認済みのUTM
  if (!utm) {
    return "";
  }
  const query = new URLSearchParams(); // 承認済みの値だけで作るクエリ
  for (const key of UTM_KEYS) {
    query.set(key, utm[key]);
  }
  return query.toString();
}
