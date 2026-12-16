// lib/analytics/analytics-scope.ts
// 公開HPのうち、GA4で計測してよいページ(許可リスト)と、送る固定のページ名

/**
 * 【追加】計測してよい公開ページ。キーは、末尾スラッシュなしのパス。
 * ここにないパス(管理・会員・ログイン・登録・メール確認・招待・再設定・プレビュー・フォーム・未知のページ)は、計測しない。
 * お問い合わせ(/contact)と体験申込(/session-application)は、第2段階で安全性を確認してから追加する。
 */
const ANALYTICS_PAGES: Readonly<Record<string, string>> = {
  "/explore": "トップページ",
  "/about": "チーム紹介",
  "/staff": "スタッフ紹介",
  "/policy": "指導方針",
  "/summary": "活動内容・費用",
  "/flow": "体験・見学の流れ",
  "/join": "入会のご案内",
  "/faq": "よくある質問",
  "/notice": "練習スケジュール変更",
  "/term": "クラブ規約",
};

/** 【追加】練習スケジュール変更の詳細ページ(/notice/<ID>)。IDは送らず、固定のパスに置き換える。 */
const NOTICE_DETAIL_PATTERN = /^\/notice\/[A-Za-z0-9_-]{1,64}$/;

/** 【追加】練習スケジュール変更の詳細ページとして送る、固定のパスとページ名。 */
const NOTICE_DETAIL_PAGE = {
  path: "/notice/detail",
  title: "練習スケジュール変更(詳細)",
} as const;

/**
 * 【追加】計測するページの、送信用の値。
 */
export type AnalyticsPage = {
  path: string; // GA4へ送るパス(動的IDは固定の値に置き換え済み)
  title: string; // GA4へ送る固定のページ名(画面の文字は使わない)
};

/**
 * 【追加】現在のパスが計測対象なら、送信用のパスとページ名を返す。
 * @param pathname 現在のパス(クエリ・ハッシュを含まない)。
 * @returns 計測対象なら送信用の値。対象外なら null。
 */
export function resolveAnalyticsPage(pathname: string): AnalyticsPage | null {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1) // 末尾スラッシュは同じページとして扱う
      : pathname;

  const title = Object.prototype.hasOwnProperty.call(ANALYTICS_PAGES, normalized)
    ? ANALYTICS_PAGES[normalized]
    : undefined; // 許可リストにあるページ名

  if (title !== undefined) {
    return { path: normalized, title };
  }

  if (NOTICE_DETAIL_PATTERN.test(normalized)) {
    return { path: NOTICE_DETAIL_PAGE.path, title: NOTICE_DETAIL_PAGE.title };
  }

  return null;
}
