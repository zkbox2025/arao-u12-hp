// src/infrastructure/security/club-join-context.test.ts
// 参加リンクの背景データ(Cookie)の作成・変換・検証の単体テスト。

import { describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

vi.mock("server-only", () => ({})); // server-onlyを無効にして、試験から読めるようにする

import {
  CLUB_JOIN_CONTEXT_TTL_MILLISECONDS, // 背景データの有効期間(30分)の定数
  createClubJoinContext, // クエリから背景データを作る関数
  getClubJoinContextCookieOptions, // Cookieの属性を返す関数
  parseClubJoinContext, // Cookieの値から背景データを復元する関数
  serializeClubJoinContext, // 背景データをCookieの値にする関数
} from "./club-join-context";
import { hashToken } from "./token"; // トークンのハッシュを作る関数

const now = 1_800_000_000_000; // 試験の基準時刻
const rawToken = "A".repeat(43); // 形式だけが正しい試験用のトークン

/**
 * 試験用のクエリを作る。
 * @param entries クエリの項目。
 * @returns URLSearchParams。
 */
function query(entries: Record<string, string>): URLSearchParams {
  return new URLSearchParams(entries); // クエリを作る標準のクラス
}

describe("参加リンクの背景データの作成", () => { // クエリの検証
  it("clubSlugとtokenから、ハッシュを持つ背景データを作る(生トークンは持たない)", () => {
    const context = createClubJoinContext(query({ clubSlug: "club-a", token: rawToken }), now);
    expect(context).toMatchObject({
      clubSlug: "club-a",
      tokenHash: hashToken(rawToken),
      expiresAt: now + CLUB_JOIN_CONTEXT_TTL_MILLISECONDS,
    });
    expect(JSON.stringify(context)).not.toContain(rawToken);
  });

  it("不正なクエリは、作らない", () => {
    const invalid: Record<string, string>[] = [ // 不正なクエリの例
      {},
      { clubSlug: "club-a" },
      { clubSlug: "club-a", token: "short" },
      { clubSlug: "Club_A", token: rawToken },
      { clubSlug: "club-a", token: rawToken, extra: "1" },
    ];

    for (const entries of invalid) {
      expect(createClubJoinContext(query(entries), now)).toBeNull();
    }

    const duplicated = new URLSearchParams("clubSlug=a&clubSlug=b&token=" + rawToken); // 同じキーが2つ
    expect(createClubJoinContext(duplicated, now)).toBeNull();
  });
});

describe("参加リンクの背景データの変換と検証", () => { // Cookieの往復
  it("変換して、復元できる", () => {
    const context = createClubJoinContext(query({ clubSlug: "club-a", token: rawToken }), now);
    expect(context).not.toBeNull();
    const value = serializeClubJoinContext(context!);
    expect(parseClubJoinContext(value, now + 1_000)).toEqual(context);
  });

  it("期限が過ぎたもの・壊れたもの・形式違いは、復元しない", () => {
    const context = createClubJoinContext(query({ clubSlug: "club-a", token: rawToken }), now)!;
    const value = serializeClubJoinContext(context);

    expect(parseClubJoinContext(value, context.expiresAt)).toBeNull(); // 期限ちょうど
    expect(parseClubJoinContext(value + "x", now)).toBeNull();
    expect(parseClubJoinContext("not base64url!", now)).toBeNull();
    expect(parseClubJoinContext("", now)).toBeNull();
    expect(parseClubJoinContext(undefined, now)).toBeNull();

    const forged = Buffer.from(
      JSON.stringify({ ...context, expiresAt: now + CLUB_JOIN_CONTEXT_TTL_MILLISECONDS * 2 }),
      "utf8",
    ).toString("base64url"); // 期限を延ばした偽造
    expect(parseClubJoinContext(forged, now)).toBeNull();

    const extra = Buffer.from(JSON.stringify({ ...context, extra: 1 }), "utf8").toString("base64url");
    expect(parseClubJoinContext(extra, now)).toBeNull();
  });
});

describe("Cookieの属性", () => { // セキュリティの設定
  it("JavaScriptから読めず、30分で消える", () => {
    const options = getClubJoinContextCookieOptions();
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
    expect(options.maxAge).toBe(30 * 60);
  });
});
