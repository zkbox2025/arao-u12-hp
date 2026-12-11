// tests/top-hero-actions.test.ts
// メインビジュアル写真のServer Action(認可・保存失敗時に公開中の設定を維持すること)のテスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  requireWebsiteAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  replaceTopHeroImages: vi.fn(),
  findTopHeroImages: vi.fn(),
  isTopHeroImagePathInUse: vi.fn(),
  deleteImage: vi.fn(),
  uploadImage: vi.fn(),
  imageExists: vi.fn(),
  listImages: vi.fn(),
}));

vi.mock("@/lib/auth/admin", () => ({ requireWebsiteAdmin: mocks.requireWebsiteAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/repositories/top-hero", () => ({
  replaceTopHeroImages: mocks.replaceTopHeroImages,
  findTopHeroImages: mocks.findTopHeroImages,
  isTopHeroImagePathInUse: mocks.isTopHeroImagePathInUse,
}));
vi.mock("@/lib/storage/page-content-image-storage", () => ({
  deletePageContentStorageImage: mocks.deleteImage,
  uploadPageContentImage: mocks.uploadImage,
  pageContentImageExists: mocks.imageExists,
  listPageContentImages: mocks.listImages,
  getPageContentImagePublicUrl: (path: string) => `https://example.test/${path}`,
}));

import {
  discardHeroImageAction, // 未保存の画像を捨てるAction
  saveHeroImagesAction, // 一覧を保存するAction
  uploadHeroImageAction, // 写真をアップロードするAction
} from "@/app/admin/(dashboard)/top-settings/hero-actions";

const UUID = "123e4567-e89b-42d3-a456-426614174000"; // テスト用のUUID
const PATH = `page-content/TOP/HERO_VISUAL/${UUID}.jpg`; // 正しい保存先
const OLD_PATH = `page-content/TOP/HERO_VISUAL/223e4567-e89b-42d3-a456-426614174000.jpg`; // 保存済みの古い画像
const payload = JSON.stringify([
  { imagePath: PATH, imageAlt: "説明", mobile: { x: 50, y: 50 }, desktop: { x: 50, y: 50 } },
]);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireWebsiteAdmin.mockResolvedValue(undefined);
  mocks.isTopHeroImagePathInUse.mockResolvedValue(false);
  mocks.imageExists.mockResolvedValue(true);
  mocks.replaceTopHeroImages.mockResolvedValue([OLD_PATH]);
  mocks.findTopHeroImages.mockResolvedValue([]);
  mocks.listImages.mockResolvedValue([]);
  mocks.deleteImage.mockResolvedValue(undefined);
});

describe("権限のない利用者", () => {
  it("どのActionも、権限の確認で止まり、何も変更しない", async () => {
    mocks.requireWebsiteAdmin.mockRejectedValue(new Error("forbidden"));
    const formData = new FormData();
    formData.set("file", new File([Uint8Array.from([0xff, 0xd8, 0xff])], "a.jpg", { type: "image/jpeg" }));

    await expect(uploadHeroImageAction(formData)).rejects.toThrow();
    await expect(saveHeroImagesAction(payload)).rejects.toThrow();
    await expect(discardHeroImageAction(PATH)).rejects.toThrow();
    expect(mocks.uploadImage).not.toHaveBeenCalled();
    expect(mocks.replaceTopHeroImages).not.toHaveBeenCalled();
    expect(mocks.deleteImage).not.toHaveBeenCalled();
  });
});

describe("アップロード", () => {
  it("中身が画像でないファイルは、形式を偽っても断る", async () => {
    const formData = new FormData();
    formData.set("file", new File(["<svg></svg>"], "a.jpg", { type: "image/jpeg" }));
    expect(await uploadHeroImageAction(formData)).toMatchObject({ ok: false });
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("容量超過は断る", async () => {
    const formData = new FormData();
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set([0xff, 0xd8, 0xff]);
    formData.set("file", new File([big], "a.jpg", { type: "image/jpeg" }));
    expect(await uploadHeroImageAction(formData)).toMatchObject({ ok: false });
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("正しい画像は、ストレージへ保存し、DBは変えない", async () => {
    mocks.uploadImage.mockResolvedValue({ imagePath: PATH, imageUrl: "https://example.test/x.jpg" });
    const formData = new FormData();
    formData.set("file", new File([Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])], "a.jpg", { type: "image/png" }));
    expect(await uploadHeroImageAction(formData)).toEqual({ ok: true, imagePath: PATH, imageUrl: "https://example.test/x.jpg" });
    expect(mocks.uploadImage.mock.calls[0][0].file.type).toBe("image/jpeg"); // 申告ではなく、中身の形式で保存する
    expect(mocks.replaceTopHeroImages).not.toHaveBeenCalled();
  });
});

describe("保存", () => {
  it("成功したら、公開ページのキャッシュを更新し、使われなくなった古い画像だけを消す", async () => {
    expect(await saveHeroImagesAction(payload)).toMatchObject({ ok: true });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/explore");
    expect(mocks.deleteImage).toHaveBeenCalledWith(OLD_PATH);
    expect(mocks.deleteImage).not.toHaveBeenCalledWith(PATH);
  });

  it("保存(DB)に失敗したら、公開中の画像を消さず、キャッシュも更新しない", async () => {
    mocks.replaceTopHeroImages.mockRejectedValue(new Error("db"));
    expect(await saveHeroImagesAction(payload)).toMatchObject({ ok: false });
    expect(mocks.deleteImage).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("アップロードされていない画像を指す保存は、断る", async () => {
    mocks.imageExists.mockResolvedValue(false);
    expect(await saveHeroImagesAction(payload)).toMatchObject({ ok: false });
    expect(mocks.replaceTopHeroImages).not.toHaveBeenCalled();
  });

  it("不正な内容は、DBに触れずに断る", async () => {
    expect(await saveHeroImagesAction("not json")).toMatchObject({ ok: false });
    expect(await saveHeroImagesAction(JSON.stringify([{ imagePath: "x" }]))).toMatchObject({ ok: false });
    expect(mocks.replaceTopHeroImages).not.toHaveBeenCalled();
  });
});

describe("未保存の画像の破棄", () => {
  it("公開中の画像と、保存先以外のパスは、消さない", async () => {
    mocks.isTopHeroImagePathInUse.mockResolvedValue(true);
    await discardHeroImageAction(PATH);
    await discardHeroImageAction("page-content/TOP/ABOUT_SUMMARY_BODY/x.jpg");
    expect(mocks.deleteImage).not.toHaveBeenCalled();
  });

  it("使われていない未保存の画像は、消す", async () => {
    await discardHeroImageAction(PATH);
    expect(mocks.deleteImage).toHaveBeenCalledWith(PATH);
  });
});
