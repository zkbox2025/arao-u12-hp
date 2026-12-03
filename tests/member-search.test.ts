// tests/member-search.test.ts
// メンバー検索ボックスの絞り込み判定の単体テスト

import { describe, expect, it } from "vitest"; // テスト定義関数 / 期待値関数

import {
  matchesMemberSearch, // 検索文字列のすべての語を含むかの判定関数
  normalizeMemberSearchText, // 比較用に正規化する関数
  splitMemberSearchTerms, // 空白区切りで語に分ける関数
} from "@/domain/club/member/member-search";

const target = "山田 太郎 Taro.Yamada@example.com 代表者 在籍中"; // 検索対象の例（氏名・メール・権限・状態）

describe("メンバー検索の絞り込み判定", () => { // テストグループを定義する関数
  it("空・空白だけの検索は全員に一致する", () => { // テストケースを定義する関数
    expect(matchesMemberSearch(target, "")).toBe(true); // 判定関数 / 期待値関数
    expect(matchesMemberSearch(target, "  　 ")).toBe(true); // 判定関数 / 期待値関数
  });

  it("氏名・メール・権限・状態のどれでも一致する", () => { // テストケースを定義する関数
    for (const query of ["山田", "yamada@", "代表者", "在籍"]) {
      expect(matchesMemberSearch(target, query)).toBe(true); // 判定関数 / 期待値関数
    }
  });

  it("英字の大小と全角半角を区別しない", () => { // テストケースを定義する関数
    expect(matchesMemberSearch(target, "TARO.YAMADA")).toBe(true); // 判定関数 / 期待値関数
    expect(matchesMemberSearch(target, "ｔａｒｏ")).toBe(true); // 判定関数 / 期待値関数
  });

  it("空白区切りはすべての語を含む場合だけ一致する", () => { // テストケースを定義する関数
    expect(matchesMemberSearch(target, "山田 在籍")).toBe(true); // 判定関数 / 期待値関数
    expect(matchesMemberSearch(target, "山田 停止")).toBe(false); // 判定関数 / 期待値関数
  });

  it("含まない語は一致しない", () => { // テストケースを定義する関数
    expect(matchesMemberSearch(target, "佐藤")).toBe(false); // 判定関数 / 期待値関数
  });

  it("正規化と語の分割", () => { // テストケースを定義する関数
    expect(normalizeMemberSearchText("  ＡＢＣ ")).toBe("abc"); // 正規化関数 / 期待値関数
    expect(splitMemberSearchTerms("a　b  c")).toEqual(["a", "b", "c"]); // 分割関数 / 期待値関数
    expect(splitMemberSearchTerms("   ")).toEqual([]); // 分割関数 / 期待値関数
  });
});
