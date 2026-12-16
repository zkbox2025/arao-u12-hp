// lib/analytics/analytics-config.test.ts
// GA4を読み込んでよい条件(環境変数)の判定のテスト

import { describe, expect, it } from "vitest"; // テストの関数

import {
  isAllowedAnalyticsHost, // 許可ホストかを返す関数
  isBlockedAnalyticsHost, // 除外ホストかを返す関数
  resolveAnalyticsConfig, // 環境変数から設定を作る関数
} from "@/lib/analytics/analytics-config"; // 検証する関数

/** すべての条件がそろった環境変数(架空の値)。 */
const READY_ENV = {
  ANALYTICS_GA4_ENABLED: "true",
  ANALYTICS_GA4_MEASUREMENT_ID: "G-TEST123456",
  ANALYTICS_ALLOWED_HOSTS: "example.test, www.example.test",
  VERCEL_ENV: "production",
} as const;

describe("resolveAnalyticsConfig", () => {
  it("すべての条件がそろうと、設定を返す", () => {
    expect(resolveAnalyticsConfig(READY_ENV)).toEqual({
      measurementId: "G-TEST123456",
      allowedHosts: ["example.test", "www.example.test"],
    });
  });

  it("既定(何も設定しない)では、無効", () => {
    expect(resolveAnalyticsConfig({})).toBeNull();
  });

  it.each([
    ["有効フラグがtrueでない", { ANALYTICS_GA4_ENABLED: "false" }],
    ["有効フラグが未設定", { ANALYTICS_GA4_ENABLED: undefined }],
    ["Previewである", { VERCEL_ENV: "preview" }],
    ["開発環境である", { VERCEL_ENV: "development" }],
    ["Vercelの環境ではない", { VERCEL_ENV: undefined }],
    ["測定IDがない", { ANALYTICS_GA4_MEASUREMENT_ID: "" }],
    ["測定IDの形式が違う(UA-)", { ANALYTICS_GA4_MEASUREMENT_ID: "UA-12345-1" }],
    ["測定IDが小文字", { ANALYTICS_GA4_MEASUREMENT_ID: "g-test123456" }],
    ["許可ホストがない", { ANALYTICS_ALLOWED_HOSTS: "" }],
  ])("条件が欠けると無効: %s", (_label, override) => {
    expect(resolveAnalyticsConfig({ ...READY_ENV, ...override })).toBeNull();
  });

  it("NODE_ENVがproductionでも、Vercelの本番でなければ無効", () => {
    expect(
      resolveAnalyticsConfig({ ...READY_ENV, VERCEL_ENV: "preview", NODE_ENV: "production" }),
    ).toBeNull();
  });

  it("許可ホストにlocalhost・LAN・一時トンネルが書かれても、取り除く", () => {
    expect(
      resolveAnalyticsConfig({
        ...READY_ENV,
        ANALYTICS_ALLOWED_HOSTS:
          "localhost,192.168.1.5,abc.trycloudflare.com,x.ngrok-free.dev,y.vercel.app,example.test",
      })?.allowedHosts,
    ).toEqual(["example.test"]);
  });

  it("許可ホストがすべて除外対象なら無効", () => {
    expect(
      resolveAnalyticsConfig({ ...READY_ENV, ANALYTICS_ALLOWED_HOSTS: "localhost,192.168.0.1" }),
    ).toBeNull();
  });
});

describe("isAllowedAnalyticsHost", () => {
  const config = { measurementId: "G-TEST123456", allowedHosts: ["example.test"] };

  it("許可したホストだけ、true(大文字小文字は区別しない)", () => {
    expect(isAllowedAnalyticsHost("example.test", config)).toBe(true);
    expect(isAllowedAnalyticsHost("EXAMPLE.test", config)).toBe(true);
    expect(isAllowedAnalyticsHost("other.test", config)).toBe(false);
    expect(isAllowedAnalyticsHost("sub.example.test", config)).toBe(false);
  });

  it("LAN・localhost・一時トンネルは、設定に書いてあってもfalse", () => {
    const loose = { measurementId: "G-TEST123456", allowedHosts: ["localhost", "192.168.1.5"] };
    expect(isAllowedAnalyticsHost("localhost", loose)).toBe(false);
    expect(isAllowedAnalyticsHost("192.168.1.5", loose)).toBe(false);
  });
});

describe("isBlockedAnalyticsHost", () => {
  it.each(["localhost", "127.0.0.1", "10.0.0.2", "192.168.210.188", "172.16.0.1", "mac.local", "a.trycloudflare.com"])(
    "%s は除外対象",
    (host) => {
      expect(isBlockedAnalyticsHost(host)).toBe(true);
    },
  );

  it("通常の公開ドメインは、除外対象ではない", () => {
    expect(isBlockedAnalyticsHost("example.test")).toBe(false);
    expect(isBlockedAnalyticsHost("172.32.0.1")).toBe(false);
  });
});
