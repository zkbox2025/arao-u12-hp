// src/application/club/push/notify-club-content-push.ts
// 投稿(イベント・お知らせ)の保存成功後に、通知の送信待ちを作り、応答後に送信を始める

import "server-only";

import {
  randomUUID,//ランダムなUUIDを作る標準関数
} from "node:crypto";

import {
  after,//応答後に処理を続けるNext.jsの関数
} from "next/server";

import {
  hasClubFeature,//プランに応じて機能が有効かを判定する関数
} from "@/domain/club/plan-features";
import type {
  PushContentType,//通知の対象の種類の型
  PushNotificationKind,//通知のきっかけの型
} from "@/domain/club/push/push-notification-policy";
import {
  sendPendingPushDeliveries,//送信待ちを取り出して送る関数
} from "@/src/application/club/push/send-pending-push-deliveries";
import {
  prisma,//Prismaクライアント
} from "@/src/infrastructure/prisma/client";

import type {
  ClubMemberRole,//クラブ内の役割の型
} from "@/types/prisma";

/** 通知を作る入力。 */
export type NotifyClubContentPushInput = {
  clubId: string; // 認可済みのクラブID
  contentType: PushContentType; // イベントかお知らせか
  contentId: string; // イベントまたはお知らせのID
  kind: PushNotificationKind; // 新規公開か、公開済みの更新か
  targetRoles: readonly ClubMemberRole[]; // 公開対象の役割
  actorUserId: string; // 操作した本人(通知しない)
};

/**
 * 通知の送信待ちの一覧を作る。対象は、公開対象の役割でACTIVEな所属を持ち、端末を登録している利用者(操作者を除く)。
 * 未読チェックの有無とは無関係。1回の操作・1端末につき1件だけ作る。
 * @param input 通知の入力
 * @returns 作った送信記録のID
 */
export async function enqueueClubPushDeliveries(
  input: NotifyClubContentPushInput,
): Promise<string[]> {
  const club = await prisma.club.findUnique({ // 1件取得するPrismaメソッド
    where: { id: input.clubId },
    select: { planType: true },
  });
  if (!club || !hasClubFeature(club.planType, "CLUB_APP")) {
    return [];
  }
  // 対象のイベント・お知らせが、このクラブのものであることを確認する(他クラブの投稿へ送信待ちを作らない)。
  const content =
    input.contentType === "EVENT"
      ? await prisma.clubEvent.findFirst({ // 1件検索するPrismaメソッド
          where: { id: input.contentId, clubId: input.clubId },
          select: { id: true },
        })
      : await prisma.clubNotice.findFirst({ // 1件検索するPrismaメソッド
          where: { id: input.contentId, clubId: input.clubId },
          select: { id: true },
        });
  if (!content) {
    return [];
  }
  const memberships = await prisma.clubMembership.findMany({ // 複数件取得するPrismaメソッド
    where: {
      clubId: input.clubId,
      status: "ACTIVE",
      role: { in: [...input.targetRoles] },
      userId: { not: input.actorUserId },
      user: { pushSubscriptions: { some: {} } },
    },
    select: {
      userId: true,
      user: { select: { pushSubscriptions: { select: { id: true } } } },
    },
  });

  const operationId = randomUUID(); // この操作の識別子
  const isEvent = input.contentType === "EVENT";
  const rows = memberships.flatMap((membership) => // 端末ごとの行へ展開する関数
    membership.user.pushSubscriptions.map((subscription) => ({
      id: randomUUID(),
      clubId: input.clubId,
      subscriptionId: subscription.id,
      userId: membership.userId,
      eventId: isEvent ? input.contentId : null,
      noticeId: isEvent ? null : input.contentId,
      kind: `${input.contentType}_${input.kind}` as
        | "EVENT_CREATED"
        | "EVENT_UPDATED"
        | "NOTICE_CREATED"
        | "NOTICE_UPDATED", // 型アサーション: 組み立てた種別
      operationId,
    })),
  );
  if (rows.length === 0) {
    return [];
  }
  await prisma.clubPushDelivery.createMany({ // 一括作成のPrismaメソッド
    data: rows,
    skipDuplicates: true,
  });
  return rows.map((row) => row.id);
}

/**
 * 保存成功後に呼ぶ。通知の失敗は、保存した投稿を失敗にしない(例外を投げない)。
 * 作った送信待ちは、応答後にすぐ送り、残りはCronが再送する。
 * @param input 通知の入力
 */
export async function notifyClubContentPush(
  input: NotifyClubContentPushInput,
): Promise<void> {
  try {
    const deliveryIds = await enqueueClubPushDeliveries(input); // 送信待ち一覧を作る関数
    if (deliveryIds.length === 0) {
      return;
    }
    after(async () => { // 応答後に実行するNext.jsの関数
      try {
        await sendPendingPushDeliveries({ deliveryIds, limit: deliveryIds.length }); // 送信関数
      } catch {
        // 送信待ちはDBに残るため、Cronが後から回収する。
      }
    });
  } catch (error) {
    console.error("club_push_enqueue_failed", { // 固定名と種別だけを記録する(本文・endpointは出さない)
      clubId: input.clubId,
      contentType: input.contentType,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }
}
