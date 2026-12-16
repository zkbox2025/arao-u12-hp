// lib/analytics/analytics-browser.test.ts
// 解析用Cookieの削除対象と、ドメイン候補のテスト

import { describe, expect, it } from "vitest"; // テストの関数

import {
  listAnalyticsCookieNames, // 削除対象のCookie名を取り出す関数
  listCookieDomainCandidates, // 削除を試すドメインの候補を返す関数
} from "@/lib/analytics/analytics-browser"; // 検証する関数

describe("listAnalyticsCookieNames", () => {
  it("GA4の解析用Cookieだけを取り出し、認証Cookieなどは対象にしない", () => {
    const cookieString =
      "_ga=GA1.1.1; _ga_ABC123XYZ=GS2.1; _gid=1; _gat_gtag=1; sb-project-auth-token=SECRET; club-join-context=x; _gaming=1";
    expect(listAnalyticsCookieNames(cookieString)).toEqual(["_ga", "_ga_ABC123XYZ", "_gid", "_gat_gtag"]);
  });

  it("Cookieがなければ空", () => {
    expect(listAnalyticsCookieNames("")).toEqual([]);
  });
});

describe("listCookieDomainCandidates", () => {
  it("指定なし・ホスト・親ドメインの順に試す", () => {
    expect(listCookieDomainCandidates("www.example.test")).toEqual([undefined, ".www.example.test", ".example.test"]);
    expect(listCookieDomainCandidates("example.test")).toEqual([undefined, ".example.test"]);
  });
});
