// src/application/club/push/send-pending-push-deliveries.ts
// 通知の送信待ちを取り出して送る。送信直前に、所属・権限・公開状態・端末の持ち主を再確認する

import "server-only";

import {
  randomUUID,//ランダムなUUIDを作る標準関数
} from "node:crypto";

import {
  hasClubFeature,//プランに応じて機能が有効かを判定する関数
} from "@/domain/club/plan-features";
import {
  buildPushPayload,//通知の内容(固定文面・移動先)を作る関数
  classifyPushSendError,//送信失敗の扱いを分類する関数
  computeNextPushAttemptAt,//次の再送時刻を決める関数
  PUSH_MAX_ATTEMPTS,//処理権の取得回数の上限
  type PushContentType,//通知の対象の種類の型
  type PushNotificationKind,//通知のきっかけの型
} from "@/domain/club/push/push-notification-policy";
import {
  prisma,//Prismaクライアント
} from "@/src/infrastructure/prisma/client";
import {
  sendWebPush,//通知を1通送る関数
} from "@/src/infrastructure/push/web-push-sender";

/** 処理権(リース)の有効時間。5分。 */
const LEASE_MILLISECONDS = 5 * 60 * 1000;

/** 同時に送る件数。 */
const SEND_CONCURRENCY = 10;

/** 処理権を取得できる条件(送信待ちで時刻が来た、または処理中でリースが切れた)。 */
function claimableWhere(now: Date) {
  return {
    attemptCount: { lt: PUSH_MAX_ATTEMPTS },
    OR: [
      { status: "PENDING" as const, nextAttemptAt: { lte: now } },
      { status: "PROCESSING" as const, leaseExpiresAt: { lt: now } },
    ],
  };
}

/**
 * 1件の処理権を原子的に取得する。他のworkerが先に取った場合はnull。
 * @param id 送信記録のID
 * @param now 現在時刻
 * @returns 取得できた場合は合言葉
 */
async function claimPushDelivery(id: string, now: Date): Promise<string | null> {
  const claimToken = randomUUID(); // 処理権の合言葉
  const result = await prisma.clubPushDelivery.updateMany({ // 条件付き更新のPrismaメソッド
    where: { id, ...claimableWhere(now) },
    data: {
      status: "PROCESSING",
      claimToken,
      leaseExpiresAt: new Date(now.getTime() + LEASE_MILLISECONDS),
      attemptCount: { increment: 1 },
    },
  });
  return result.count === 1 ? claimToken : null;
}

/**
 * 合言葉が一致する処理中の行だけを、結果で更新する(古いworkerの結果は反映しない)。
 * @param id 送信記録のID
 * @param claimToken 処理権の合言葉
 * @param data 更新内容
 */
async function finishPushDelivery(
  id: string,
  claimToken: string,
  data: {
    status: "SENT" | "FAILED" | "SKIPPED" | "PENDING";
    errorCode?: string | null;
    nextAttemptAt?: Date;
    sentAt?: Date;
  },
): Promise<void> {
  await prisma.clubPushDelivery.updateMany({ // 条件付き更新のPrismaメソッド
    where: { id, claimToken, status: "PROCESSING" },
    data: {
      ...data,
      claimToken: null,
      leaseExpiresAt: null,
    },
  });
}

/**
 * 処理権を取得済みの1件を送る。
 * @param id 送信記録のID
 * @param claimToken 処理権の合言葉
 */
async function processPushDelivery(id: string, claimToken: string): Promise<void> {
  const delivery = await prisma.clubPushDelivery.findUnique({ // 1件取得するPrismaメソッド
    where: { id },
    select: {
      kind: true,
      userId: true,
      clubId: true,
      eventId: true,
      noticeId: true,
      attemptCount: true,
      subscription: { select: { id: true, userId: true, endpoint: true, p256dh: true, auth: true } },
      club: { select: { name: true, slug: true, planType: true } },
      event: { select: { clubId: true, status: true, targetRoles: true } },
      notice: { select: { clubId: true, status: true, targetRoles: true } },
    },
  });
  if (!delivery) {
    return;
  }

  const content = delivery.event ?? delivery.notice; // 対象のイベントまたはお知らせ
  const contentId = delivery.eventId ?? delivery.noticeId;
  // 対象が無い・非公開・クラブアプリが使えない・端末の持ち主が変わった場合は送らない。
  if (
    !content ||
    !contentId ||
    content.clubId !== delivery.clubId || // 【追加】配信行のクラブと、対象の所属クラブが一致しなければ送らない
    content.status !== "PUBLISHED" ||
    !hasClubFeature(delivery.club.planType, "CLUB_APP") ||
    delivery.subscription.userId !== delivery.userId
  ) {
    await finishPushDelivery(id, claimToken, { status: "SKIPPED", errorCode: "NOT_ELIGIBLE" });
    return;
  }
  // 送信直前に、公開対象の役割で、ACTIVEな所属があることを確認する。
  const membership = await prisma.clubMembership.findFirst({ // 1件検索するPrismaメソッド
    where: {
      clubId: delivery.clubId,
      userId: delivery.userId,
      status: "ACTIVE",
      role: { in: content.targetRoles },
    },
    select: { id: true },
  });
  if (!membership) {
    await finishPushDelivery(id, claimToken, { status: "SKIPPED", errorCode: "NOT_ELIGIBLE" });
    return;
  }

  const contentType: PushContentType = delivery.eventId ? "EVENT" : "NOTICE";
  const kind: PushNotificationKind = delivery.kind.endsWith("_CREATED") ? "CREATED" : "UPDATED";
  const result = await sendWebPush( // 通知を1通送る関数
    delivery.subscription,
    buildPushPayload({ // 通知の内容を作る関数
      contentType,
      kind,
      clubName: delivery.club.name,
      clubSlug: delivery.club.slug,
      contentId,
    }),
  );

  if (result.ok) {
    // 受付成功。実際に端末へ届いたかまでは分からない。
    await finishPushDelivery(id, claimToken, { status: "SENT", sentAt: new Date(), errorCode: null });
    return;
  }
  const outcome = result.configMissing ? "RETRY" : classifyPushSendError(result.statusCode); // 分類関数
  if (outcome === "GONE") {
    // 端末の登録が失効した。登録を削除する(この送信記録も一緒に消える)。
    await prisma.clubPushSubscription.deleteMany({ where: { id: delivery.subscription.id } });
    return;
  }
  if (outcome === "PERMANENT") {
    await finishPushDelivery(id, claimToken, { status: "FAILED", errorCode: `HTTP_${result.statusCode}` });
    return;
  }
  const errorCode = result.configMissing
    ? "CONFIG_MISSING"
    : result.statusCode
      ? `HTTP_${result.statusCode}`
      : "NETWORK";
  const nextAttemptAt = computeNextPushAttemptAt(delivery.attemptCount, new Date()); // 次の再送時刻の関数
  if (!nextAttemptAt) {
    await finishPushDelivery(id, claimToken, { status: "FAILED", errorCode });
    return;
  }
  await finishPushDelivery(id, claimToken, { status: "PENDING", errorCode, nextAttemptAt });
}

/**
 * 送信待ちを取り出して送る。投稿直後は配信IDを指定し、Cronは指定せず全体から取り出す。
 * 1件の失敗が他の件を止めない。
 * @param input.deliveryIds 送る送信記録のID(省略時は全体)
 * @param input.limit 一度に処理する最大件数
 */
export async function sendPendingPushDeliveries(input: {
  deliveryIds?: readonly string[];
  limit: number;
}): Promise<void> {
  const now = new Date();
  // 上限まで試してもリースが切れたままの処理中は、失敗として終わらせる。
  await prisma.clubPushDelivery.updateMany({ // 条件付き更新のPrismaメソッド
    where: {
      status: "PROCESSING",
      leaseExpiresAt: { lt: now },
      attemptCount: { gte: PUSH_MAX_ATTEMPTS },
    },
    data: { status: "FAILED", errorCode: "LEASE_EXPIRED", claimToken: null, leaseExpiresAt: null },
  });

  const candidates = await prisma.clubPushDelivery.findMany({ // 複数件取得するPrismaメソッド
    where: {
      ...claimableWhere(now),
      ...(input.deliveryIds ? { id: { in: [...input.deliveryIds] } } : {}),
    },
    orderBy: { nextAttemptAt: "asc" },
    take: input.limit,
    select: { id: true },
  });

  for (let start = 0; start < candidates.length; start += SEND_CONCURRENCY) {
    const chunk = candidates.slice(start, start + SEND_CONCURRENCY); // 同時に処理する分
    await Promise.all( // 並列実行の標準関数
      chunk.map(async ({ id }) => { // 1件ずつの処理コールバック
        try {
          const claimToken = await claimPushDelivery(id, now); // 処理権の取得関数
          if (claimToken) {
            await processPushDelivery(id, claimToken); // 1件を送る関数
          }
        } catch {
          // 想定外の失敗は、リースが切れた後にCronが再処理する。詳細は出さない。
        }
      }),
    );
  }
}
