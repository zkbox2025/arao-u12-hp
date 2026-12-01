// tests/club-join-proxy.test.ts
// proxy.ts の参加リンクの入口(/club-join)の単体テスト。クエリをCookieへ移し、URLに生トークンを残さない。

import { NextRequest, NextResponse } from "next/server"; // Next.jsのリクエスト・レスポンスの型
import { describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("@/src/infrastructure/supabase/middleware", () => ({
  updateSession: async () => NextResponse.next(), // セッション更新のモック
}));

import { config, proxy } from "@/proxy"; // 検査する関数と、matcherの設定
import {
  CLUB_JOIN_CONTEXT_COOKIE_NAME, // 参加リンクの背景データのCookie名
  parseClubJoinContext, // Cookieの値から背景データを復元する関数
} from "@/src/infrastructure/security/club-join-context";
import {
  CLUB_JOIN_CONFIRM_COOKIE_NAME, // 確認メールの背景データのCookie名
  parseClubJoinConfirmContext, // 確認メールのCookieの値から背景データを復元する関数
} from "@/src/infrastructure/security/club-join-confirm-context";
import { hashToken } from "@/src/infrastructure/security/token"; // トークンのハッシュを作る関数

const RAW_TOKEN = "B".repeat(43); // 形式だけが正しい試験用のトークン

/**
 * 試験用のリクエストを作る。
 * @param search クエリ文字列。
 * @param method HTTPメソッド。
 * @returns NextRequest。
 */
function request(search: string, method = "GET"): NextRequest {
  return new NextRequest(`https://app.example.test/club-join${search}`, { method }); // リクエストを作るNext.jsのクラス
}

describe("参加リンクの入口(proxy)", () => { // クエリのCookie化と転送
  it("matcherに、/club-joinを含む", () => {
    expect(config.matcher).toContain("/club-join");
  });

  it("正しいクエリを、ハッシュだけのCookieに移し、クエリのないURLへ転送する", async () => {
    const response = await proxy(request(`?clubSlug=club-a&token=${RAW_TOKEN}`));
    const location = new URL(response.headers.get("location") ?? "");

    expect(response.status).toBe(307);
    expect(location.pathname).toBe("/club-join");
    expect(location.search).toBe("");
    expect(location.href).not.toContain(RAW_TOKEN);

    const cookie = response.cookies.get(CLUB_JOIN_CONTEXT_COOKIE_NAME);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.value).not.toContain(RAW_TOKEN);
    expect(parseClubJoinContext(cookie?.value)).toMatchObject({
      clubSlug: "club-a",
      tokenHash: hashToken(RAW_TOKEN),
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("不正なクエリは、固定のエラーつきのURLへ転送し、Cookieを消す", async () => {
    const response = await proxy(request("?clubSlug=club-a&token=short"));
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.searchParams.get("error")).toBe("invalid-link");
    expect(response.cookies.get(CLUB_JOIN_CONTEXT_COOKIE_NAME)?.value).toBe("");
  });

  it("クエリのない表示・固定エラーの表示・POSTは、そのまま通す", async () => {
    for (const [search, method] of [
      ["", "GET"],
      ["?error=invalid-link", "GET"],
      ["", "POST"],
    ] as const) {
      const response = await proxy(request(search, method));
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("cache-control")).toBe("no-store");
      // 【追加】POSTのOriginが"null"にならないよう、同じサイト内だけリファラーを許す
      expect(response.headers.get("referrer-policy")).toBe("same-origin");
    }
  });
});

describe("確認メールのリンクの入口(proxy)", () => { // 【追加】token_hashのCookie化と転送
  const TOKEN_HASH = "a1B2c3D4e5F6g7H8i9J0"; // 形式だけが正しい試験用のトークン

  /**
   * 試験用の確認メールのリンクへのリクエストを作る。
   * @param search クエリ文字列。
   * @param method HTTPメソッド。
   * @returns NextRequest。
   */
  function confirmRequest(search: string, method = "GET"): NextRequest {
    return new NextRequest(`https://app.example.test/club-join/confirm${search}`, { method }); // リクエストを作るNext.jsのクラス
  }

  it("matcherに、確認ページと状況ページを含む", () => {
    expect(config.matcher).toContain("/club-join/confirm");
    expect(config.matcher).toContain("/club-join/status");
  });

  it("token_hashを、Cookieに移し、クエリのないURLへ転送する", async () => {
    const response = await proxy(confirmRequest(`?token_hash=${TOKEN_HASH}`));
    const location = new URL(response.headers.get("location") ?? "");

    expect(response.status).toBe(307);
    expect(location.pathname).toBe("/club-join/confirm");
    expect(location.search).toBe("");
    expect(location.href).not.toContain(TOKEN_HASH);
    expect(parseClubJoinConfirmContext(response.cookies.get(CLUB_JOIN_CONFIRM_COOKIE_NAME)?.value)).toMatchObject({
      tokenHash: TOKEN_HASH,
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("不正なクエリは、固定のエラーつきのURLへ転送し、Cookieを消す", async () => {
    const response = await proxy(confirmRequest("?token_hash=short"));
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.searchParams.get("error")).toBe("invalid-link");
    expect(response.cookies.get(CLUB_JOIN_CONFIRM_COOKIE_NAME)?.value).toBe("");
  });

  it("クエリのない表示・POSTは、そのまま通す(Originが空にならない方針)", async () => {
    for (const method of ["GET", "POST"]) {
      const response = await proxy(confirmRequest("", method));
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("referrer-policy")).toBe("same-origin");
    }
  });
});
