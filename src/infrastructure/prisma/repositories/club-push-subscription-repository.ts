// src/infrastructure/prisma/repositories/club-push-subscription-repository.ts
// Web Pushの受信登録(端末ごと)を保存・削除・確認するRepository

import "server-only";

import type {
  PushSubscriptionInput,//受信登録の検証済みの値の型
} from "@/domain/club/push/push-subscription";
import {
  prisma,//Prismaクライアント
} from "@/src/infrastructure/prisma/client";

/**
 * 受信登録を保存する。同じendpointがある場合は、持ち主と鍵を更新する(端末の再登録・アカウント切替)。
 * @param params.userId 認証済みの利用者ID
 * @param params.subscription 検証済みの受信登録
 * @returns 登録のID
 */
export async function upsertClubPushSubscription(params: {
  userId: string;
  subscription: PushSubscriptionInput;
}): Promise<{ id: string }> {
  const { userId, subscription } = params; // 引数の分割
  return prisma.clubPushSubscription.upsert({ // 保存または更新するPrismaメソッド
    where: { endpoint: subscription.endpoint },
    create: {
      userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.p256dh,
      auth: subscription.auth,
    },
    update: {
      userId,
      p256dh: subscription.p256dh,
      auth: subscription.auth,
    },
    select: { id: true },
  });
}

/**
 * 本人の受信登録を、endpointで削除する。他人の登録は消さない。
 * @param params.userId 認証済みの利用者ID
 * @param params.endpoint 削除する端末のendpoint
 * @returns 削除した件数
 */
export async function deleteClubPushSubscriptionByEndpoint(params: {
  userId: string;
  endpoint: string;
}): Promise<number> {
  const result = await prisma.clubPushSubscription.deleteMany({ // 条件に合う行を削除するPrismaメソッド
    where: { userId: params.userId, endpoint: params.endpoint },
  });
  return result.count;
}

/**
 * 本人の受信登録を、IDで削除する(ログアウト時)。他人の登録は消さない。
 * @param params.userId 認証済みの利用者ID
 * @param params.id 削除する登録のID
 * @returns 削除した件数
 */
export async function deleteClubPushSubscriptionById(params: {
  userId: string;
  id: string;
}): Promise<number> {
  const result = await prisma.clubPushSubscription.deleteMany({ // 条件に合う行を削除するPrismaメソッド
    where: { userId: params.userId, id: params.id },
  });
  return result.count;
}

/**
 * 本人の受信登録として、endpointが保存済みかを確認する。
 * @param params.userId 認証済みの利用者ID
 * @param params.endpoint 確認する端末のendpoint
 * @returns 保存済みの場合はその登録のID、なければnull
 */
export async function findClubPushSubscriptionId(params: {
  userId: string;
  endpoint: string;
}): Promise<string | null> {
  const row = await prisma.clubPushSubscription.findFirst({ // 1件検索するPrismaメソッド
    where: { userId: params.userId, endpoint: params.endpoint },
    select: { id: true },
  });
  return row?.id ?? null;
}
