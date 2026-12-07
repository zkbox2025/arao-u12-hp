// src/application/club/push/get-unread-badge-count.ts
// アプリのアイコンに出す未読バッジの数(お知らせの未読 + 終了前のイベントの未読)を、利用者ごとに合計する

import "server-only";

import {
  hasClubFeature,//プランに応じて機能が有効かを判定する関数
} from "@/domain/club/plan-features";
import {
  sumBadgeCount,//クラブごとの未読数を合計して整える関数
} from "@/domain/club/push/unread-badge";
import {
  prisma,//Prismaクライアント
} from "@/src/infrastructure/prisma/client";
import {
  countUnreadClubEventsForMember,//終了前のイベントの未読件数を数える関数
} from "@/src/infrastructure/prisma/repositories/club-event-repository";
import {
  countUnreadClubNoticesForMember,//お知らせの未読件数を数える関数
} from "@/src/infrastructure/prisma/repositories/club-notice-repository";

/**
 * 利用者の、ACTIVEかつクラブアプリが使えるクラブすべての未読数を合計する。
 * 既存の既読情報だけを使い、別のカウンターは持たない。
 * @param userId 認証済みの利用者ID(クライアントの値は使わない)
 * @param now 現在日時
 * @returns 未読の合計(0以上の整数)
 */
export async function getUnreadBadgeCount(
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const memberships = await prisma.clubMembership.findMany({ // 所属を取得するPrismaメソッド
    where: { userId, status: "ACTIVE" },
    select: {
      id: true,
      role: true,
      clubId: true,
      club: { select: { planType: true } },
    },
  });
  const enabled = memberships.filter((membership) =>
    hasClubFeature(membership.club.planType, "CLUB_APP"), // 機能の有効判定の関数
  );
  const counts = await Promise.all( // 並列実行の標準関数
    enabled.map(async (membership) => {
      const [notices, events] = await Promise.all([
        countUnreadClubNoticesForMember({
          clubId: membership.clubId,
          membershipId: membership.id,
          role: membership.role,
        }),
        countUnreadClubEventsForMember({
          clubId: membership.clubId,
          membershipId: membership.id,
          role: membership.role,
          now,
        }),
      ]);
      return notices + events;
    }),
  );
  return sumBadgeCount(counts);
}
