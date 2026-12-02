// src/application/club/join/cleanup-club-join-requests.ts
//メール確認の期限切れの申請のDBを期限切れにしてかつAuthを削除する(Cron用)。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.7)

import "server-only";

import {
  expireClubJoinRequests, // 期限切れの申請をEXPIREDにする関数
  isClubJoinAuthUserDeletable, // 確認前のAuthユーザーを消してよいかをDBで判定する関数
} from "@/src/infrastructure/prisma/repositories/club-join-repository";
import {
  deleteUnconfirmedClubJoinAuthUser, // 未確認・未ログインのAuthユーザーだけを削除する関数
} from "@/src/infrastructure/supabase/club-join-auth";

/** 1回の実行で処理する、メール確認待ちの上限件数。 */
const CLEANUP_BATCH_LIMIT = 100;

/** 整理の結果。件数だけを持つ(メール・ID・名前は、持たない)。 */
export type ClubJoinCleanupResult = {
  expiredAwaitingApprovalCount: number; // 承認待ちからEXPIREDにした件数
  expiredUnconfirmedCount: number; // メール確認待ちからEXPIREDにした件数
  deletedAuthUserCount: number; // 削除したAuthユーザーの件数
  keptAuthUserCount: number; // 条件に合わず、削除しなかったAuthユーザーの件数
};

/**
 * メール確認の期限切れの申請のDBを期限切れにしてかつAuthを削除する。Authユーザーは、DBの条件とAuthの条件を両方満たすものだけを削除する。
 * 1件の失敗は、他の件の処理を止めない(削除しなかった件数に数える)。
 * @param input 現在日時(試験用の任意の値)。
 * @returns 件数だけの結果。
 */
export async function cleanupClubJoinRequests(
  input: { now?: Date } = {}, // 現在日時(試験で固定するための任意の値)
): Promise<ClubJoinCleanupResult> {
  const expired = await expireClubJoinRequests({ // 期限切れをEXPIREDにする関数
    now: input.now,
    limit: CLEANUP_BATCH_LIMIT,
  });

  const targets = new Map<string, string>(); // 同じAuthユーザーを1回だけ扱う標準のMap(id → メール)

  for (const request of expired.unconfirmedRequests) {
    targets.set(request.authUserId, request.email);
  }

  let deletedAuthUserCount = 0;
  let keptAuthUserCount = 0;

  for (const [authUserId, email] of targets) {
    try {
      const deletable = await isClubJoinAuthUserDeletable(authUserId); // DB側の条件を確認する関数
      const deleted = deletable
        ? await deleteUnconfirmedClubJoinAuthUser({ authUserId, email }) // Auth側の条件も確認して削除する関数
        : false;

      if (deleted) {
        deletedAuthUserCount += 1;
      } else {
        keptAuthUserCount += 1;
      }
    } catch {
      keptAuthUserCount += 1; // 原文は残さない
    }
  }

  return {
    expiredAwaitingApprovalCount: expired.expiredAwaitingApprovalCount,
    expiredUnconfirmedCount: expired.unconfirmedRequests.length,
    deletedAuthUserCount,
    keptAuthUserCount,
  };
}
