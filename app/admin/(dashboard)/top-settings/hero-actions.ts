// app/admin/(dashboard)/top-settings/hero-actions.ts
// メインビジュアル写真のServer Action(アップロード・未保存画像の破棄・保存)。全ての操作で、HP管理者を確認する。

"use server";

import { revalidatePath } from "next/cache"; // 指定したパスのキャッシュを更新する関数

import {
  TOP_HERO_ALLOWED_LABEL, // 対応形式の説明
  TOP_HERO_MAX_FILE_SIZE, // 写真1枚の容量の上限
  TOP_HERO_STORAGE_BLOCK_KEY, // 保存先のブロック名
  TOP_HERO_STORAGE_PAGE_KEY, // 保存先のページ名
  TOP_HERO_STORAGE_PREFIX, // 保存先のフォルダ
} from "@/constants/top-hero";
import { requireWebsiteAdmin } from "@/lib/auth/admin"; // HP管理者かを確認する関数
import {
  isTopHeroImagePathInUse, // 画像がDBで使われているかを返す関数
  replaceTopHeroImages, // 写真の一覧を丸ごと置き換える関数
  type TopHeroImageView, // 表示用データの型
  findTopHeroImages, // 表示順の写真を取得する関数
} from "@/lib/repositories/top-hero";
import {
  deletePageContentStorageImage, // ストレージの画像を削除する関数
  getPageContentImagePublicUrl, // パスから公開URLを作る関数
  listPageContentImages, // フォルダ内のファイル一覧を取る関数
  pageContentImageExists, // ファイルの有無を確認する関数
  uploadPageContentImage, // 画像をストレージへ保存する関数
} from "@/lib/storage/page-content-image-storage";
import {
  detectHeroImageType, // 画像の形式を中身から判定する関数
  isHeroImagePath, // 保存先のパスの形を確認する関数
  validateHeroDrafts, // 保存内容を検証する関数
} from "@/lib/top-hero/top-hero-policy";

/** 未保存のまま残った画像を整理するまでの時間(ミリ秒)。別の管理者の作業中の画像を消さないよう長めにする。 */
const STALE_UPLOAD_MS = 24 * 60 * 60 * 1000;

/** アップロード結果(画面へ返す固定の形)。 */
export type HeroUploadResult =
  | { ok: true; imagePath: string; imageUrl: string } // 未保存のまま、ストレージへ保存した画像
  | { ok: false; message: string }; // 固定メッセージ

/** 保存結果(画面へ返す固定の形)。 */
export type HeroSaveResult =
  | { ok: true; images: TopHeroImageView[] } // 保存後の最新の一覧
  | { ok: false; message: string }; // 固定メッセージ。公開中の設定は変わっていない

/**
 * 写真を1枚アップロードする。DBは変えない(保存ボタンを押すまで、公開画面は変わらない)。
 * @param formData file(画像ファイル)を持つフォーム。
 * @returns 保存した画像のパスと公開URL。または固定メッセージ。
 */
export async function uploadHeroImageAction(formData: FormData): Promise<HeroUploadResult> {
  await requireWebsiteAdmin(); // 管理者でなければ中断する関数

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "写真を選んでください。" };
  }
  if (file.size > TOP_HERO_MAX_FILE_SIZE) {
    return { ok: false, message: "写真の容量が大きすぎます。5MB以下にしてください。" };
  }

  const bytes = new Uint8Array(await file.arrayBuffer()); // ファイルの中身
  const type = detectHeroImageType(bytes); // 中身から形式を判定する関数
  if (!type) {
    return { ok: false, message: `対応していない形式です。${TOP_HERO_ALLOWED_LABEL}を選んでください。` };
  }

  try {
    const uploaded = await uploadPageContentImage({
      file: new File([bytes], "hero", { type }), // 判定した形式で保存する(申告された形式は使わない)
      pageKey: TOP_HERO_STORAGE_PAGE_KEY,
      blockKey: TOP_HERO_STORAGE_BLOCK_KEY,
    });
    return { ok: true, imagePath: uploaded.imagePath, imageUrl: uploaded.imageUrl };
  } catch (error) {
    console.error("メインビジュアルのアップロードに失敗しました", { error });
    return { ok: false, message: "アップロードできませんでした。もう一度お試しください。" };
  }
}

/**
 * 未保存でアップロードした画像を捨てる(差し替え・削除の操作のとき)。DBで使われている画像は消さない。
 * @param imagePath 捨てたい画像のパス。
 * @returns 常にok(失敗しても、後の整理で消えるため、画面は止めない)。
 */
export async function discardHeroImageAction(imagePath: string): Promise<{ ok: true }> {
  await requireWebsiteAdmin(); // 管理者でなければ中断する関数

  if (!isHeroImagePath(imagePath)) {
    return { ok: true }; // 保存先以外のパスは、何もしない
  }

  try {
    if (!(await isTopHeroImagePathInUse(imagePath))) { // 公開中の画像は消さない
      await deletePageContentStorageImage(imagePath);
    }
  } catch (error) {
    console.error("未保存のメインビジュアル画像の削除に失敗しました", { imagePath, error });
  }
  return { ok: true };
}

/**
 * 写真の一覧を保存する。成功したときだけ、公開画面へ反映する。失敗したときは、公開中の設定を変えない。
 * @param payload 画面で編集した一覧(JSON文字列)。
 * @returns 保存後の一覧。または固定メッセージ。
 */
export async function saveHeroImagesAction(payload: string): Promise<HeroSaveResult> {
  await requireWebsiteAdmin(); // 管理者でなければ中断する関数

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload); // 画面から受け取った文字列を復元する
  } catch {
    return { ok: false, message: "保存内容を読み取れませんでした。" };
  }

  const validation = validateHeroDrafts(parsed); // 保存内容を検証する関数
  if (!validation.success) {
    return { ok: false, message: validation.message };
  }

  try {
    // DBで使われていない画像は、アップロード済みの実在するファイルだけを許可する
    for (const draft of validation.drafts) {
      const inUse = await isTopHeroImagePathInUse(draft.imagePath);
      if (!inUse && !(await pageContentImageExists(draft.imagePath))) {
        return { ok: false, message: "アップロードした写真が見つかりません。もう一度アップロードしてください。" };
      }
    }

    const previousPaths = await replaceTopHeroImages(validation.drafts, getPageContentImagePublicUrl); // 一覧の置き換え(失敗時は元のまま)
    const keptPaths = new Set(validation.drafts.map((draft) => draft.imagePath));

    // ここから先は、保存済み。公開用の設定を反映してから、不要な画像を整理する
    revalidatePath("/explore");
    revalidatePath("/");
    revalidatePath("/admin/top-settings");

    for (const oldPath of previousPaths) {
      if (!keptPaths.has(oldPath) && isHeroImagePath(oldPath)) { // 保存先の画像だけを、整理の対象にする
        try {
          await deletePageContentStorageImage(oldPath);
        } catch (error) {
          console.error("不要なメインビジュアル画像の削除に失敗しました", { oldPath, error });
        }
      }
    }
    await sweepStaleHeroUploads(keptPaths); // 放置された未保存の画像を整理する関数

    return { ok: true, images: await findTopHeroImages() };
  } catch (error) {
    console.error("メインビジュアルの保存に失敗しました", { error });
    return { ok: false, message: "保存できませんでした。公開中の設定は変わっていません。もう一度お試しください。" };
  }
}

/**
 * 保存されないまま、一定時間が過ぎた画像を整理する。失敗しても、保存の成否には影響させない。
 * @param keptPaths 今回の保存で使う画像のパス。
 */
async function sweepStaleHeroUploads(keptPaths: Set<string>): Promise<void> {
  try {
    const files = await listPageContentImages(TOP_HERO_STORAGE_PREFIX); // フォルダ内の一覧
    const now = Date.now();
    for (const file of files) {
      const isStale = file.createdAt !== null && now - file.createdAt.getTime() > STALE_UPLOAD_MS;
      if (isStale && isHeroImagePath(file.path) && !keptPaths.has(file.path)) {//保存で使う画像ではない
        if (!(await isTopHeroImagePathInUse(file.path))) { // DBで使われていないことを再確認する
          await deletePageContentStorageImage(file.path);
        }
      }
    }
  } catch (error) {
    console.error("未保存のメインビジュアル画像の整理に失敗しました", { error });
  }
}
