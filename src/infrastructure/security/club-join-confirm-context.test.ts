// src/infrastructure/security/club-join-confirm-context.test.ts
// 確認メールの背景データ(Cookie)の作成・変換・検証の単体テスト。

import { describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

vi.mock("server-only", () => ({})); // server-onlyを無効にして、試験から読めるようにする

import {
  CLUB_JOIN_CONFIRM_TTL_MILLISECONDS, // 背景データの有効期間(30分)の定数
  createClubJoinConfirmContext, // クエリから背景データを作る関数
  getClubJoinConfirmCookieOptions, // Cookieの属性を返す関数
  parseClubJoinConfirmContext, // Cookieの値から背景データを復元する関数
  serializeClubJoinConfirmContext, // 背景データをCookieの値にする関数
} from "./club-join-confirm-context";

const now = 1_800_000_000_000; // 試験の基準時刻
const tokenHash = "a1B2c3D4e5F6g7H8i9J0"; // 形式だけが正しい試験用のトークン

describe("確認メールの背景データの作成", () => { // クエリの検証
  it("token_hashだけのクエリから、背景データを作る", () => {
    const context = createClubJoinConfirmContext(
      new URLSearchParams({ token_hash: tokenHash }), // クエリを作る標準のクラス
      now,
    );
    expect(context).toMatchObject({
      tokenHash,
      expiresAt: now + CLUB_JOIN_CONFIRM_TTL_MILLISECONDS,
    });
  });

  it("不正なクエリは、作らない", () => {
    const invalid = [
      new URLSearchParams(),
      new URLSearchParams({ token_hash: "short" }),
      new URLSearchParams({ token_hash: `${tokenHash}!` }),
      new URLSearchParams({ token_hash: tokenHash, type: "signup" }),
      new URLSearchParams(`token_hash=${tokenHash}&token_hash=${tokenHash}`),
    ];

    for (const query of invalid) {
      expect(createClubJoinConfirmContext(query, now)).toBeNull();
    }
  });
});

describe("確認メールの背景データの変換と検証", () => { // Cookieの往復
  const created = createClubJoinConfirmContext(
    new URLSearchParams({ token_hash: tokenHash }), // クエリを作る標準のクラス
    now,
  );

  it("変換して、復元できる", () => {
    const value = serializeClubJoinConfirmContext(created!); // Cookieの値にする関数
    expect(parseClubJoinConfirmContext(value, now)).toEqual(created);
  });

  it("期限が過ぎた値・壊れた値・余分な項目は、拒否する", () => {
    const value = serializeClubJoinConfirmContext(created!); // Cookieの値にする関数
    expect(
      parseClubJoinConfirmContext(value, now + CLUB_JOIN_CONFIRM_TTL_MILLISECONDS),
    ).toBeNull();
    expect(parseClubJoinConfirmContext("not base64!", now)).toBeNull();
    expect(parseClubJoinConfirmContext(undefined, now)).toBeNull();

    const extra = Buffer.from(
      JSON.stringify({ ...created, extra: 1 }), // 余分な項目を足したJSON
      "utf8",
    ).toString("base64url");
    expect(parseClubJoinConfirmContext(extra, now)).toBeNull();
  });

  it("Cookieは、JavaScriptから読めず、30分で消える", () => {
    expect(getClubJoinConfirmCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      maxAge: 1_800,
    });
  });
});
