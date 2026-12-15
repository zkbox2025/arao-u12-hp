// lib/top-hero/top-hero-policy.ts
// メインビジュアル写真の検証ルール(画像の形式判定・保存内容の検証)。画面にも、サーバーにも依存しない。

import {
  TOP_HERO_ALT_MAX_LENGTH, // 代替テキストの最大文字数
  TOP_HERO_MAX_IMAGES, // 写真の最大枚数
  TOP_HERO_STORAGE_PREFIX, // ストレージ内の保存先
} from "@/constants/top-hero";

/** 画像形式の判定結果(対応外ならnull)。 */
export type HeroImageType = "image/jpeg" | "image/png" | "image/webp";

/** 位置(0〜100の整数)。 */
export type HeroFocal = {
  x: number; // 横(0=左端、100=右端)
  y: number; // 縦(0=上端、100=下端)
};

/** 保存したい写真1枚の内容(画面から受け取る、未検証の値を検証した後の形)。 */
export type HeroImageDraft = {
  imagePath: string; // ストレージ内のパス(既存または、アップロード済みの未保存の画像)
  imageAlt: string; // 代替テキスト
  mobile: HeroFocal; // スマホの中心位置
  desktop: HeroFocal; // PCの中心位置
};

/** 保存内容の検証結果。 */
export type HeroDraftsValidation =
  | { success: true; drafts: HeroImageDraft[] } // 検証済みの並び(表示順)
  | { success: false; message: string }; // 画面へ返す固定メッセージ

/** 保存先のパスの形(UUID + 対応する拡張子)。他の場所のファイルを指せないようにする。 */
const HERO_IMAGE_PATH_PATTERN = new RegExp(
  `^${TOP_HERO_STORAGE_PREFIX.replace(/\//g, "\\/")}\\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)$`,
);

/**
 * ファイルの先頭のバイトから、画像の形式を判定する(拡張子や申告された形式は信用しない)。
 * @param bytes ファイルの先頭を含むバイト列。
 * @returns 対応する形式。対応外ならnull。
 */
export function detectHeroImageType(bytes: Uint8Array): HeroImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg"; // JPEGの開始印
  }
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)
  ) {
    return "image/png"; // PNGの開始印
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp"; // WebPの開始印
  }
  return null;
}

/**
 * 保存先のパスが、メインビジュアル用の正しい形かを確認する。
 * @param value 確認する値。
 * @returns 正しい形ならtrue。
 */
export function isHeroImagePath(value: unknown): value is string {
  return typeof value === "string" && HERO_IMAGE_PATH_PATTERN.test(value);
}

/**
 * 位置の値を、0〜100の整数に丸める。数でなければ中央(50)にする。
 * @param value 画面から受け取った値。
 * @returns 0〜100の整数。
 */
export function clampFocal(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 50;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

/**
 * 画面から受け取った保存内容(未検証)を検証し、表示順のままの並びにする（一つずつデータを検証する）
 * @param input JSONから復元した、未検証の値。
 * @returns 検証済みの並び。または固定メッセージ。
 */
export function validateHeroDrafts(input: unknown): HeroDraftsValidation {
  if (!Array.isArray(input)) {
    return { success: false, message: "保存内容を読み取れませんでした。" };
  }
  if (input.length > TOP_HERO_MAX_IMAGES) {
    return { success: false, message: `写真は最大${TOP_HERO_MAX_IMAGES}枚までです。` };
  }

  const drafts: HeroImageDraft[] = [];
  const usedPaths = new Set<string>();

  for (const raw of input) {
    const item = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const mobile = (item.mobile ?? {}) as Record<string, unknown>;
    const desktop = (item.desktop ?? {}) as Record<string, unknown>;
    const imageAlt = typeof item.imageAlt === "string" ? item.imageAlt.trim() : "";

    if (!isHeroImagePath(item.imagePath)) {
      return { success: false, message: "写真の情報が正しくありません。" };
    }
    if (usedPaths.has(item.imagePath)) {//重複がないか確認する
      return { success: false, message: "同じ写真が重複しています。" };
    }
    // 画像の説明は、任意(空なら、飾りの画像として扱う)
    if (imageAlt.length > TOP_HERO_ALT_MAX_LENGTH) {
      return {
        success: false,
        message: `画像の説明は${TOP_HERO_ALT_MAX_LENGTH}文字以内で入力してください。`,
      };
    }

    usedPaths.add(item.imagePath);//重複チェックに加える
    drafts.push({
      imagePath: item.imagePath,
      imageAlt,
      mobile: { x: clampFocal(mobile.x), y: clampFocal(mobile.y) },
      desktop: { x: clampFocal(desktop.x), y: clampFocal(desktop.y) },
    });
  }

  return { success: true, drafts };
}

/**
 * 公開してよい画像URLかを確認する(自サイトのストレージのURLだけ。ローカルのhttpも許す)。
 * @param value 画像URL。
 * @param supabaseUrl 許可するSupabaseのURL(環境変数の値)。
 * @returns 許可できるならtrue。
 */
export function isAllowedHeroImageUrl(value: string, supabaseUrl: string | undefined): boolean {
  if (!supabaseUrl) {
    return false;
  }
  try {
    const url = new URL(value);
    // 既存の画像URLの確認と同じく、ホスト名で判定する(ローカルのSupabaseはhttp)
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.hostname === new URL(supabaseUrl).hostname
    );
  } catch {
    return false;
  }
}
