-- Web Push(スマホへの通知)の送信待ち・結果を保存するテーブルを追加する。新規テーブル・enumのみ(既存データは変えない)。
-- イベント・お知らせのどちらか一方だけを対象にするCHECK制約は、Prisma schemaで表現できないため、このmigrationで定義する。
BEGIN;


-- CreateEnum
CREATE TYPE "PushDeliveryKind" AS ENUM ('EVENT_CREATED', 'EVENT_UPDATED', 'NOTICE_CREATED', 'NOTICE_UPDATED');

-- CreateEnum
CREATE TYPE "PushDeliveryStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "ClubPushDelivery" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "clubId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT,
    "noticeId" TEXT,
    "kind" "PushDeliveryKind" NOT NULL,
    "operationId" TEXT NOT NULL,
    "status" "PushDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimToken" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "errorCode" TEXT,

    CONSTRAINT "ClubPushDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClubPushDelivery_claimToken_key" ON "ClubPushDelivery"("claimToken");

-- CreateIndex
CREATE INDEX "ClubPushDelivery_status_nextAttemptAt_idx" ON "ClubPushDelivery"("status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClubPushDelivery_operationId_subscriptionId_key" ON "ClubPushDelivery"("operationId", "subscriptionId");

-- AddForeignKey
ALTER TABLE "ClubPushDelivery" ADD CONSTRAINT "ClubPushDelivery_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubPushDelivery" ADD CONSTRAINT "ClubPushDelivery_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "ClubPushSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubPushDelivery" ADD CONSTRAINT "ClubPushDelivery_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ClubEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubPushDelivery" ADD CONSTRAINT "ClubPushDelivery_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "ClubNotice"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 対象は、イベントかお知らせのどちらか一方だけにする。
ALTER TABLE "ClubPushDelivery"
    ADD CONSTRAINT "ClubPushDelivery_exactly_one_content_check"
    CHECK (num_nonnulls("eventId", "noticeId") = 1);

-- ブラウザー向けpolicyを作らず、既存のサーバーDB接続だけで利用する。
ALTER TABLE public."ClubPushDelivery" ENABLE ROW LEVEL SECURITY;

-- 作成roleのdefault privilegesに依存せず、Data API用ロールとPUBLICから権限を剥奪する。
REVOKE ALL PRIVILEGES
    ON TABLE public."ClubPushDelivery"
    FROM PUBLIC, anon, authenticated;

COMMIT;
