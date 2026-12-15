// lib/repositories/top-hero.ts
// メインビジュアル写真のDB操作(公開画面の取得・管理画面の保存)

import { prisma } from "@/src/infrastructure/prisma/client"; // Prismaクライアント
import type { HeroImageDraft } from "@/lib/top-hero/top-hero-policy"; // 保存内容の型

/** 公開画面・管理画面で使う、メインビジュアル写真1枚の表示用データ。 */
export type TopHeroImageView = {
  id: string; // ID
  imagePath: string; // ストレージ内のパス
  imageUrl: string; // 公開URL
  imageAlt: string; // 代替テキスト
  mobile: { x: number; y: number }; // スマホの中心位置
  desktop: { x: number; y: number }; // PCの中心位置
};

/**
 * 表示順のメインビジュアル写真を取得する。
 * @returns 表示順に並んだ写真(0枚なら空の配列)。
 */
export async function findTopHeroImages(): Promise<TopHeroImageView[]> {
  const rows = await prisma.topHeroImage.findMany({ orderBy: { sortOrder: "asc" } }); // 表示順に取得するPrismaメソッド
  return rows.map((row) => ({
    id: row.id,
    imagePath: row.imagePath,
    imageUrl: row.imageUrl,
    imageAlt: row.imageAlt,
    mobile: { x: row.mobileFocalX, y: row.mobileFocalY },
    desktop: { x: row.desktopFocalX, y: row.desktopFocalY },
  }));
}

/**
 * 保存内容で、写真の一覧を丸ごと置き換える(1つのトランザクション。途中で失敗したら、元のまま。保存前のデータを返す)。
 * @param drafts 検証済みの保存内容(表示順)。
 * @param urlOf パスから公開URLを作る関数。
 * @returns 置き換えの前にDBにあった画像のパス(保存成功後の削除の判断に使う)。
 */
export async function replaceTopHeroImages(
  drafts: HeroImageDraft[],
  urlOf: (imagePath: string) => string,
): Promise<string[]> {
  return prisma.$transaction(async (tx) => { // トランザクションを実行するPrismaメソッド
    const before = await tx.topHeroImage.findMany({ select: { imagePath: true } });
    await tx.topHeroImage.deleteMany({}); // 一覧を空にしてから、順番どおりに作り直す
    await tx.topHeroImage.createMany({
      data: drafts.map((draft, index) => ({
        sortOrder: index,
        imagePath: draft.imagePath,
        imageUrl: urlOf(draft.imagePath),
        imageAlt: draft.imageAlt,
        mobileFocalX: draft.mobile.x,
        mobileFocalY: draft.mobile.y,
        desktopFocalX: draft.desktop.x,
        desktopFocalY: draft.desktop.y,
      })),
    });
    return before.map((row) => row.imagePath);
  });
}

/**
 * 指定したパスの画像が、DBで使われているかを返す(未保存の画像を捨てるときの安全確認)。
 * @param imagePath ストレージ内のパス。
 * @returns 使われていればtrue。
 */
export async function isTopHeroImagePathInUse(imagePath: string): Promise<boolean> {
  const count = await prisma.topHeroImage.count({ where: { imagePath } }); // 件数を数えるPrismaメソッド
  return count > 0;
}
