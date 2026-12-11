-- 公開トップページのメインビジュアル写真を保存するテーブルを追加する。新規テーブルのみ(既存データは変えない)。
BEGIN;

-- CreateTable
CREATE TABLE "TopHeroImage" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "imagePath" TEXT NOT NULL,
    "imageAlt" TEXT NOT NULL,
    "mobileFocalX" INTEGER NOT NULL DEFAULT 50,
    "mobileFocalY" INTEGER NOT NULL DEFAULT 50,
    "desktopFocalX" INTEGER NOT NULL DEFAULT 50,
    "desktopFocalY" INTEGER NOT NULL DEFAULT 50,

    CONSTRAINT "TopHeroImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TopHeroImage_sortOrder_idx" ON "TopHeroImage"("sortOrder");

-- 位置は0〜100の範囲だけを許す(画面の検証をすり抜けた値を、DBでも拒否する)。
ALTER TABLE "TopHeroImage" ADD CONSTRAINT "TopHeroImage_focal_range_check"
    CHECK (
        "mobileFocalX" BETWEEN 0 AND 100
        AND "mobileFocalY" BETWEEN 0 AND 100
        AND "desktopFocalX" BETWEEN 0 AND 100
        AND "desktopFocalY" BETWEEN 0 AND 100
    );

-- ブラウザー向けpolicyを作らず、既存のサーバーDB接続だけで利用する。
ALTER TABLE public."TopHeroImage" ENABLE ROW LEVEL SECURITY;

-- 作成roleのdefault privilegesに依存せず、Data API用ロールとPUBLICから権限を剥奪する。
REVOKE ALL PRIVILEGES
    ON TABLE public."TopHeroImage"
    FROM PUBLIC, anon, authenticated;

COMMIT;
