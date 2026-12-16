// lib/analytics/analytics-consent.test.ts
// 同意の保存形式と、6か月の期限のテスト

import { describe, expect, it } from "vitest"; // テストの関数

import {
  readConsentStatus, // 保存された同意の状態を求める関数
  serializeConsent, // 同意を保存する文字列にする関数
} from "@/lib/analytics/analytics-consent"; // 検証する関数

const DECIDED = new Date("2026-01-31T00:00:00.000Z"); // 選択した日時(月末で、期限の計算を確かめる)

describe("同意の保存と読み出し", () => {
  it("許可・拒否を、保存して読み出せる", () => {
    expect(readConsentStatus(serializeConsent("granted", DECIDED), DECIDED)).toBe("granted");
    expect(readConsentStatus(serializeConsent("denied", DECIDED), DECIDED)).toBe("denied");
  });

  it("選択の6か月後の直前までは有効、6か月後に期限切れ(未選択に戻る)", () => {
    const raw = serializeConsent("granted", DECIDED); // 2026-01-31 の選択
    expect(readConsentStatus(raw, new Date("2026-07-30T23:59:59.000Z"))).toBe("granted");
    expect(readConsentStatus(raw, new Date("2026-07-31T00:00:00.000Z"))).toBe("unset");
  });

  it.each([
    ["未保存", null],
    ["空文字", ""],
    ["JSONでない", "granted"],
    ["配列", "[]"],
    ["版が違う", JSON.stringify({ v: 2, choice: "granted", decidedAt: DECIDED.toISOString() })],
    ["選択が不正", JSON.stringify({ v: 1, choice: "maybe", decidedAt: DECIDED.toISOString() })],
    ["日時が不正", JSON.stringify({ v: 1, choice: "granted", decidedAt: "invalid" })],
    ["日時がない", JSON.stringify({ v: 1, choice: "granted" })],
  ])("壊れた保存は未選択: %s", (_label, raw) => {
    expect(readConsentStatus(raw, DECIDED)).toBe("unset");
  });

  it("未来の日時(端末の時計の異常)は未選択", () => {
    const raw = serializeConsent("granted", new Date("2027-01-01T00:00:00.000Z"));
    expect(readConsentStatus(raw, DECIDED)).toBe("unset");
  });
});
