// app/api/cron/club-join-requests/route.ts
//メール確認の期限切れを整理するCron用API(1時間ごと)。CRON_SECRETで保護する。
//DBを期限切れにしてかつAuthを削除する
// 設計:docs/implementation/phases/member-join-link-plan.md(5.7)

import { NextResponse } from "next/server"; // JSONの応答を作るNext.jsのクラス

import {
  cleanupClubJoinRequests, // 期限切れの参加申請を整理する関数
} from "@/src/application/club/join/cleanup-club-join-requests";
import {
  isAuthorizedCronRequest, // CronのAuthorizationヘッダーが正しいかを検証する関数
} from "@/src/application/cron/cron-authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic"; // キャッシュせず、毎回実行する

/**
 * Cronから呼ばれ、期限切れの参加申請を整理して、件数だけを返す。
 * @param request Cronのリクエスト(Authorization: Bearer <CRON_SECRET>)。
 * @returns 成功時は件数、認証失敗は401、失敗は固定メッセージの500。
 */
export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCronRequest(request)) { // 認証を検証する関数
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await cleanupClubJoinRequests(); // 整理を実行する関数

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("club_join_cleanup_cron_failed", { // 例外名だけを記録する(本文・ID・メールは出さない)
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    return NextResponse.json({ ok: false, message: "Cleanup failed" }, { status: 500 });
  }
}
