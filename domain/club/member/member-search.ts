// domain/club/member/member-search.ts
// メンバー管理ページの検索ボックス用の、絞り込み判定（純粋関数）

/**
 * 検索文字列を、比較用に正規化する。
 * 全角・半角の違いと英字の大小を無視し、前後の空白を除く。
 * @param value 入力された文字列、または検索対象の文字列
 * @returns 比較用の文字列
 */
export function normalizeMemberSearchText(value: string): string {
  return value.normalize("NFKC").toLowerCase().trim(); // 全角半角を統一する標準メソッド / 小文字化メソッド / 空白除去メソッド
}

/**
 * 検索文字列を、空白区切りの語に分ける。
 * @param query 入力された検索文字列
 * @returns 正規化済みの語の配列（空なら空配列）
 */
export function splitMemberSearchTerms(query: string): string[] {
  const normalized = normalizeMemberSearchText(query); // 正規化する関数
  if (normalized === "") {
    return [];
  }
  return normalized.split(/\s+/); // 空白で分割するメソッド
}

/**
 * 検索対象の文字列が、すべての語を含むかを判定する（AND検索）。
 * @param searchText 氏名・メール・権限・状態などをつないだ検索対象の文字列
 * @param query 入力された検索文字列
 * @returns 語が空、またはすべての語を含むなら true
 */
export function matchesMemberSearch(
  searchText: string,
  query: string,
): boolean {
  const terms = splitMemberSearchTerms(query); // 語に分ける関数
  if (terms.length === 0) {
    return true;
  }
  const target = normalizeMemberSearchText(searchText); // 検索対象を正規化する関数
  return terms.every((term) => target.includes(term)); // 全語の包含を確認するメソッド
}
