// lib/analytics/analytics-url.test.ts
// GA4へ送るURL・参照元・UTMの整形のテスト

import { describe, expect, it } from "vitest"; // テストの関数

import {
  APPROVED_UTM_SETS, // 承認済みのUTMの組み合わせ
  buildApprovedUtmQuery, // 承認済みUTMのクエリを作る関数
  buildSafePageLocation, // 送信用のURLを作る関数
  buildSafeReferrer, // 送信用の参照元を作る関数
  extractApprovedUtm, // 承認済みUTMを取り出す関数
} from "@/lib/analytics/analytics-url"; // 検証する関数

const ORIGIN = "https://example.test"; // 架空のオリジン

describe("承認済みのUTM", () => {
  it("5つの専用URLの値が、仕様どおり", () => {
    expect(APPROVED_UTM_SETS.map((set) => Object.values(set).join("/"))).toEqual([
      "instagram/social/recruitment/bio",
      "instagram/social/recruitment/story",
      "line/social/recruitment/invitation",
      "flyer/qr/recruitment/print",
      "tournament/qr/recruitment/program",
    ]);
  });

  it("承認済みの4つがそろうと、取り出せる", () => {
    expect(
      extractApprovedUtm("?utm_source=instagram&utm_medium=social&utm_campaign=recruitment&utm_content=bio"),
    ).toEqual({
      utm_source: "instagram",
      utm_medium: "social",
      utm_campaign: "recruitment",
      utm_content: "bio",
    });
  });

  it.each([
    ["承認外のsource", "utm_source=evil&utm_medium=social&utm_campaign=recruitment&utm_content=bio"],
    ["組み合わせの不一致", "utm_source=instagram&utm_medium=qr&utm_campaign=recruitment&utm_content=bio"],
    ["contentがない", "utm_source=instagram&utm_medium=social&utm_campaign=recruitment"],
    ["重複した値", "utm_source=instagram&utm_source=line&utm_medium=social&utm_campaign=recruitment&utm_content=bio"],
    ["個人情報らしい値", "utm_source=taro@example.test&utm_medium=social&utm_campaign=recruitment&utm_content=bio"],
    ["UTMなし", "foo=bar"],
  ])("承認外は捨てる: %s", (_label, search) => {
    expect(extractApprovedUtm(search)).toBeNull();
  });
});

describe("buildSafePageLocation", () => {
  it("クエリとハッシュを送らない(秘密らしい値・ダミーの機密文字列)", () => {
    const location = buildSafePageLocation(ORIGIN, "/about", "?token=SECRET123&email=a@example.test&q=氏名");
    expect(location).toBe("https://example.test/about");
    expect(location).not.toContain("SECRET123");
    expect(location).not.toContain("example.test/about?");
  });

  it("承認済みのUTMだけ残す(他のクエリは捨てる)", () => {
    expect(
      buildSafePageLocation(
        ORIGIN,
        "/explore",
        "?token=SECRET123&utm_source=flyer&utm_medium=qr&utm_campaign=recruitment&utm_content=print",
      ),
    ).toBe(
      "https://example.test/explore?utm_source=flyer&utm_medium=qr&utm_campaign=recruitment&utm_content=print",
    );
  });
});

describe("buildApprovedUtmQuery", () => {
  it("承認済みなら、UTMだけのクエリを返す", () => {
    expect(
      buildApprovedUtmQuery("a=1&utm_source=line&utm_medium=social&utm_campaign=recruitment&utm_content=invitation"),
    ).toBe("utm_source=line&utm_medium=social&utm_campaign=recruitment&utm_content=invitation");
  });

  it("承認外・UTMなしなら、空文字", () => {
    expect(buildApprovedUtmQuery("utm_source=x")).toBe("");
    expect(buildApprovedUtmQuery("")).toBe("");
  });
});

describe("buildSafeReferrer", () => {
  it("外部の参照元は、オリジンだけ(パス・クエリを捨てる)", () => {
    expect(buildSafeReferrer("https://www.google.com/search?q=SECRET#x", ORIGIN, null)).toBe(
      "https://www.google.com/",
    );
  });

  it("サイト内の移動は、直前の安全なURLを使う", () => {
    expect(buildSafeReferrer("https://example.test/about?x=1", ORIGIN, "https://example.test/about")).toBe(
      "https://example.test/about",
    );
  });

  it("自サイトからの参照元で、直前が不明なら空文字(自己参照にしない)", () => {
    expect(buildSafeReferrer("https://example.test/contact?name=SECRET", ORIGIN, null)).toBe("");
  });

  it("参照元がない・不正・http以外なら空文字", () => {
    expect(buildSafeReferrer("", ORIGIN, null)).toBe("");
    expect(buildSafeReferrer("not a url", ORIGIN, null)).toBe("");
    expect(buildSafeReferrer("android-app://com.example/", ORIGIN, null)).toBe("");
  });
});
