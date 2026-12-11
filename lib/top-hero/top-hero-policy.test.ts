// lib/top-hero/top-hero-policy.test.ts
// メインビジュアル写真の検証ルール(形式判定・保存内容・URL)の単体テスト。

import { describe, expect, it } from "vitest"; // テストの枠組み(説明・検証)

import {
  clampFocal, // 位置を0〜100に丸める関数
  detectHeroImageType, // 画像の形式を中身から判定する関数
  isAllowedHeroImageUrl, // 公開してよい画像URLかを確認する関数
  isHeroImagePath, // 保存先のパスの形を確認する関数
  validateHeroDrafts, // 保存内容を検証する関数
} from "./top-hero-policy";

const UUID = "123e4567-e89b-42d3-a456-426614174000"; // テスト用のUUID
const PATH = `page-content/TOP/HERO_VISUAL/${UUID}.jpg`; // 正しい保存先のパス

/** 正しい保存内容1件を作る。 */
function draft(over: Record<string, unknown> = {}) {
  return { imagePath: PATH, imageAlt: " 練習風景 ", mobile: { x: 10, y: 20 }, desktop: { x: 30, y: 40 }, ...over };
}

describe("画像の形式の判定(拡張子や申告ではなく、中身で判定する)", () => {
  it("JPEG・PNG・WebPを判定する", () => {
    expect(detectHeroImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectHeroImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(detectHeroImageType(webp)).toBe("image/webp");
  });

  it("GIF・テキスト・空のファイルは、対応外にする", () => {
    expect(detectHeroImageType(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(detectHeroImageType(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(detectHeroImageType(new Uint8Array())).toBeNull();
  });
});

describe("保存先のパス", () => {
  it("メインビジュアル用の形だけを許す", () => {
    expect(isHeroImagePath(PATH)).toBe(true);
    expect(isHeroImagePath(`page-content/TOP/ABOUT_SUMMARY_BODY/${UUID}.jpg`)).toBe(false); // 他の場所の画像
    expect(isHeroImagePath(`page-content/TOP/HERO_VISUAL/../x/${UUID}.jpg`)).toBe(false);
    expect(isHeroImagePath(`page-content/TOP/HERO_VISUAL/${UUID}.gif`)).toBe(false);
    expect(isHeroImagePath(123)).toBe(false);
  });
});

describe("位置の丸め", () => {
  it("0〜100の整数にし、数でなければ中央にする", () => {
    expect(clampFocal(-5)).toBe(0);
    expect(clampFocal(150)).toBe(100);
    expect(clampFocal(33.6)).toBe(34);
    expect(clampFocal("x")).toBe(50);
    expect(clampFocal(Number.NaN)).toBe(50);
  });
});

describe("保存内容の検証", () => {
  it("正しい内容は、説明を整えて、順番のまま通す", () => {
    const result = validateHeroDrafts([draft()]);
    expect(result).toEqual({
      success: true,
      drafts: [{ imagePath: PATH, imageAlt: "練習風景", mobile: { x: 10, y: 20 }, desktop: { x: 30, y: 40 } }],
    });
  });

  it("画像の説明は、空でも保存できる(任意)", () => {
    const result = validateHeroDrafts([draft({ imageAlt: "   " })]);
    expect(result.success && result.drafts[0].imageAlt).toBe("");
  });

  it("0枚も、保存できる(全部外した状態)", () => {
    expect(validateHeroDrafts([])).toEqual({ success: true, drafts: [] });
  });

  it("11枚以上は、断る", () => {
    const many = Array.from({ length: 11 }, (_, index) =>
      draft({
        imagePath: `page-content/TOP/HERO_VISUAL/123e4567-e89b-42d3-a456-4266141740${String(index).padStart(2, "0")}.jpg`,
      }),
    );
    expect(validateHeroDrafts(many).success).toBe(false);
  });

  it.each([
    ["配列でない", "x"],
    ["パスが不正", [draft({ imagePath: "other/path.jpg" })]],
    ["説明が長すぎる", [draft({ imageAlt: "あ".repeat(101) })]],
    ["同じ写真が重複", [draft(), draft()]],
  ])("%sなら、断る", (_name, input) => {
    expect(validateHeroDrafts(input).success).toBe(false);
  });

  it("範囲外の位置は、0〜100に丸める", () => {
    const result = validateHeroDrafts([draft({ mobile: { x: -10, y: 999 } })]);
    expect(result.success && result.drafts[0].mobile).toEqual({ x: 0, y: 100 });
  });
});

describe("公開してよい画像URL", () => {
  const supabase = "https://example.supabase.co";
  it("自サイトのストレージのURL(ホスト名が一致するhttp・https)だけを許す", () => {
    expect(isAllowedHeroImageUrl("https://example.supabase.co/storage/v1/object/public/a.jpg", supabase)).toBe(true);
    expect(isAllowedHeroImageUrl("https://evil.example/a.jpg", supabase)).toBe(false);
    expect(isAllowedHeroImageUrl("http://example.supabase.co/a.jpg", supabase)).toBe(true); // ローカルのSupabaseはhttp
    expect(isAllowedHeroImageUrl("ftp://example.supabase.co/a.jpg", supabase)).toBe(false);
    expect(isAllowedHeroImageUrl("javascript:alert(1)", supabase)).toBe(false);
    expect(isAllowedHeroImageUrl("https://example.supabase.co/a.jpg", undefined)).toBe(false);
  });
});
