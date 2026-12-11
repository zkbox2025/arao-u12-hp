// lib/top-opening/top-opening-state.test.ts
// ロゴオープニングの再生条件(判定スクリプトそのもの)の単体テスト。

import { runInNewContext } from "node:vm"; // スクリプトを、疑似のブラウザ環境で実行する関数

import { describe, expect, it } from "vitest"; // テストの枠組み(説明・検証)

import {
  TOP_OPENING_DECISION_SCRIPT, // 再生するかを決めるスクリプト
  TOP_OPENING_FADE_MS, // 覆いを消す時間
  TOP_OPENING_HOLD_MS, // 中央に大きく見せる時間
  TOP_OPENING_MOVE_MS, // ロゴの移動の時間
  TOP_OPENING_TOTAL_MS, // 演出全体の時間
} from "./top-opening-state";

/** 疑似のブラウザ環境の条件。 */
type Condition = {
  pathname?: string; // 表示しているパス
  hash?: string; // # 以降
  navType?: string; // ページの開き方(navigate・reload・back_forward)
  referrer?: string; // 参照元
  reducedMotion?: boolean; // 動きを減らす設定
  withEntries?: boolean; // ナビゲーション情報があるか
};

/**
 * 条件を与えて判定スクリプトを動かし、覆いが再生状態になったかを返す。
 * @param condition ブラウザの条件。
 * @returns 再生するならtrue。
 */
function plays(condition: Condition): boolean {
  const attributes: Record<string, string> = {}; // 覆いの要素の属性
  const overlay = {
    hasAttribute: (name: string) => name === "data-top-opening",
    setAttribute: (name: string, value: string) => {
      attributes[name] = value;
    },
  };
  const history = { scrollRestoration: "auto" };
  runInNewContext(TOP_OPENING_DECISION_SCRIPT, {
    document: { currentScript: { previousElementSibling: overlay }, referrer: condition.referrer ?? "" },
    location: { pathname: condition.pathname ?? "/explore", hash: condition.hash ?? "", origin: "https://club.test" },
    window: { matchMedia: () => ({ matches: condition.reducedMotion ?? false }) },
    performance: {
      getEntriesByType: () => (condition.withEntries === false ? [] : [{ type: condition.navType ?? "navigate" }]),
    },
    history,
    URL,
  });
  return attributes["data-state"] === "playing";
}

describe("ロゴオープニングの再生条件", () => {
  it("新しいタブ・直接入力(参照元なし)で、トップページを開いたときは、再生する", () => {
    expect(plays({})).toBe(true);
  });

  it("外部サイトのリンクから開いたときは、再生する", () => {
    expect(plays({ referrer: "https://other.test/page" })).toBe(true);
  });

  it("リロードは、同じサイトの参照元があっても、再生する", () => {
    expect(plays({ navType: "reload", referrer: "https://club.test/staff" })).toBe(true);
  });

  it("ナビゲーション情報が取れない環境でも、参照元がなければ再生する", () => {
    expect(plays({ withEntries: false })).toBe(true);
  });

  it("サイト内の別ページからのリンク(参照元が同じサイト)は、再生しない", () => {
    expect(plays({ referrer: "https://club.test/staff" })).toBe(false);
  });

  it("戻る・進むでの表示は、再生しない", () => {
    expect(plays({ navType: "back_forward" })).toBe(false);
  });

  it("トップページ内の位置指定(/#practice など)は、再生しない", () => {
    expect(plays({ hash: "#practice" })).toBe(false);
  });

  it("トップページ以外は、再生しない", () => {
    expect(plays({ pathname: "/staff" })).toBe(false);
    expect(plays({ pathname: "/explore/other" })).toBe(false);
  });

  it("動きを減らす設定では、再生しない", () => {
    expect(plays({ reducedMotion: true })).toBe(false);
  });

  it("参照元が不正でも、エラーにせず、再生する", () => {
    expect(plays({ referrer: "not a url" })).toBe(true);
  });
});

describe("演出の時間", () => {
  it("中央に約2秒見せてから、約0.9秒で移動し、0.3秒で覆いを消す(全体で約3.2秒)", () => {
    expect(TOP_OPENING_HOLD_MS).toBe(2000);
    expect(TOP_OPENING_FADE_MS).toBe(300);
    expect(TOP_OPENING_HOLD_MS + TOP_OPENING_MOVE_MS + TOP_OPENING_FADE_MS).toBe(TOP_OPENING_TOTAL_MS);
  });
});
