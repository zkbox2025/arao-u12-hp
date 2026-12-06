-- Web Push(スマホへの通知)の受信登録(端末ごと)を保存するテーブルを追加する。新規テーブルのみ(既存データは変えない)。
BEGIN;

-- CreateTable
CREATE TABLE "ClubPushSubscription" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,

    CONSTRAINT "ClubPushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClubPushSubscription_endpoint_key" ON "ClubPushSubscription"("endpoint");

-- CreateIndex
CREATE INDEX "ClubPushSubscription_userId_idx" ON "ClubPushSubscription"("userId");

-- AddForeignKey
ALTER TABLE "ClubPushSubscription" ADD CONSTRAINT "ClubPushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ブラウザー向けpolicyを作らず、既存のサーバーDB接続だけで利用する(endpoint・鍵を守る)。
ALTER TABLE public."ClubPushSubscription" ENABLE ROW LEVEL SECURITY;

-- 作成roleのdefault privilegesに依存せず、Data API用ロールとPUBLICから権限を剥奪する。
REVOKE ALL PRIVILEGES
    ON TABLE public."ClubPushSubscription"
    FROM PUBLIC, anon, authenticated;

COMMIT;
