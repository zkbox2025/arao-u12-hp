// constants/top-hero.ts
// 公開トップページのメインビジュアルの共通ルール(公開画面と管理画面のプレビューで共有する)

/** 登録できる写真の最大枚数。 */
export const TOP_HERO_MAX_IMAGES = 10;

/** 写真1枚の容量の上限(バイト)。既存の画像の上限と同じ。 */
export const TOP_HERO_MAX_FILE_SIZE = 5 * 1024 * 1024;

/** 対応する画像形式(アニメーションGIFは、背景に向かないので除く)。 */
export const TOP_HERO_ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** 画面に表示する対応形式の説明。 */
export const TOP_HERO_ALLOWED_LABEL = "jpg / png / webp";

/** 代替テキストの最大文字数。 */
export const TOP_HERO_ALT_MAX_LENGTH = 100;

/** 写真の切り替え間隔(ミリ秒)。初期値は約5秒。 */
export const TOP_HERO_INTERVAL_MS = 5000;

/** クロスフェードの時間(ミリ秒)。当初の約1秒の1/4のスピード(約4秒)にした。 */
export const TOP_HERO_FADE_MS = 4000;

/** 表示領域の縦横比(幅/高さ)。スマホ(768px未満)は縦長、PCは横長。 */
export const TOP_HERO_ASPECT = {
  mobile: "3 / 5",
  desktop: "12 / 7",
} as const;

/**
 * 【追加】写真を、公開トップページ全体の固定背景にするか。
 * true: 写真は画面に固定され、本文には白い半透明の覆いが重なる。
 * false: 変更前の表示(メインビジュアルの枠の中だけに、写真を表示する)に戻る。
 */
export const TOP_HERO_FIXED_BACKGROUND = true;

/** 【追加】固定背景のとき、本文に重ねる白い半透明の覆い(数字が大きいほど、写真が薄くなる)。 */
export const TOP_HERO_BODY_OVERLAY_CLASS = "bg-white/85";

/** 【追加】固定背景のとき、管理画面のプレビューに使う縦横比(画面全体に写真が表示されるため、画面の形に近い値)。 */
export const TOP_HERO_BACKGROUND_PREVIEW_ASPECT = {
  mobile: "9 / 16",
  desktop: "16 / 9",
} as const;

/** スマホとPCを分ける画面幅(px)。Tailwindのmdと同じ。 */
export const TOP_HERO_DESKTOP_MIN_WIDTH = 768;

/** 位置の既定値(中央)。 */
export const TOP_HERO_DEFAULT_FOCAL = 50;

/** ストレージ内の保存先(PageContent画像と同じバケット・規則に載せる)。 */
export const TOP_HERO_STORAGE_PAGE_KEY = "TOP";
export const TOP_HERO_STORAGE_BLOCK_KEY = "HERO_VISUAL";
export const TOP_HERO_STORAGE_PREFIX = `page-content/${TOP_HERO_STORAGE_PAGE_KEY}/${TOP_HERO_STORAGE_BLOCK_KEY}`;
