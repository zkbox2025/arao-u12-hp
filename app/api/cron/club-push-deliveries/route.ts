// app/api/cron/club-push-deliveries/route.ts
// 通知(Web Push)の送信待ち・再送を、定期的に処理するCron用の窓口

import {
  NextResponse,
} from "next/server";

import {
  isAuthorizedCronRequest,//Cronからのリクエストが正規のものかを確認する共通関数
} from "@/src/application/cron/cron-authorization";
import {
  sendPendingPushDeliveries,//送信待ちを取り出して送る関数
} from "@/src/application/club/push/send-pending-push-deliveries";
import {
  prisma,//Prismaクライアント
} from "@/src/infrastructure/prisma/client";

/** この処理はサーバー(Node.js)で動かす。 */
export const runtime = "nodejs";

/** 送信済み・失敗・対象外の記録を残す日数。 */
const RETENTION_DAYS = 30;

/**
 * 送信待ちを最大50件処理し、古い完了記録を削除する。
 * @param request Cronからのリクエスト
 * @returns 処理を開始したことを示すJSON
 */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request)) { // Cron認証の関数
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await sendPendingPushDeliveries({ limit: 50 }); // 送信待ちの処理関数

  const threshold = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000); // 削除の基準日時
  await prisma.clubPushDelivery.deleteMany({ // 条件に合う行を削除するPrismaメソッド
    where: {
      status: { in: ["SENT", "FAILED", "SKIPPED"] },
      updatedAt: { lt: threshold },
    },
  });

  return NextResponse.json({ success: true });
}
