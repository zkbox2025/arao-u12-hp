// lib/analytics/analytics-scope.test.ts
// 計測してよい公開ページ(許可リスト)の判定のテスト

import { describe, expect, it } from "vitest"; // テストの関数

import { resolveAnalyticsPage } from "@/lib/analytics/analytics-scope"; // 検証する関数

describe("resolveAnalyticsPage", () => {
  it.each(["/explore", "/about", "/staff", "/policy", "/summary", "/flow", "/join", "/faq", "/notice", "/term"])(
    "公開ページ %s は対象",
    (path) => {
      expect(resolveAnalyticsPage(path)?.path).toBe(path);
    },
  );

  it("末尾スラッシュは同じページとして扱う", () => {
    expect(resolveAnalyticsPage("/about/")?.path).toBe("/about");
  });

  it("練習スケジュール変更の詳細は、IDを送らず固定のパスにする", () => {
    expect(resolveAnalyticsPage("/notice/ckabc123XYZ")).toEqual({
      path: "/notice/detail",
      title: "練習スケジュール変更(詳細)",
    });
  });

  it.each([
    "/",
    "/contact",
    "/session-application",
    "/admin",
    "/admin/login",
    "/club-login",
    "/club-join",
    "/club-join/confirm",
    "/club-join/status",
    "/club/arao/account",
    "/club-invitations/accept",
    "/welcome",
    "/auth/confirm",
    "/platform",
    "/platform-login",
    "/club-legal/privacy",
    "/unknown-page",
    "/explore/secret",
    "/notice/a/b",
    "/__proto__",
    "/constructor",
  ])("対象外: %s", (path) => {
    expect(resolveAnalyticsPage(path)).toBeNull();
  });

  it("ページ名は固定の文字(画面の文字を使わない)", () => {
    expect(resolveAnalyticsPage("/explore")?.title).toBe("トップページ");
  });
});
