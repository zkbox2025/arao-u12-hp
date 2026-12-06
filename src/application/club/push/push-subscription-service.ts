// src/application/club/push/push-subscription-service.ts
// 通知の受信登録の登録・確認・停止。利用者はサーバー側のログイン情報から決め、クライアントの値を信用しない

import "server-only";

import {
  validatePushSubscriptionInput,//ブラウザーから受け取った受信登録を検証する関数
} from "@/domain/club/push/push-subscription";
import {
  hasClubFeature,//プランに応じて機能が有効かを判定する関数
} from "@/domain/club/plan-features";
import {
  prisma,//Prismaクライアント
} from "@/src/infrastructure/prisma/client";
import {
  deleteClubPushSubscriptionByEndpoint,//本人の受信登録をendpointで削除する関数
  deleteClubPushSubscriptionById,//本人の受信登録をIDで削除する関数
  findClubPushSubscriptionId,//本人の受信登録のIDを探す関数
  upsertClubPushSubscription,//受信登録を保存・更新する関数
} from "@/src/infrastructure/prisma/repositories/club-push-subscription-repository";
import {
  createClient,//サーバー用のSupabaseクライアントを作る関数
} from "@/src/infrastructure/supabase/server";

/** 受信登録の操作の結果。失敗の理由は固定の分類だけにする。 */
export type PushSubscriptionServiceResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; reason: "UNAUTHENTICATED" | "FORBIDDEN" | "INVALID" | "FAILED" };

/**
 * ログイン中の利用者のIDを返す。未ログインならnull。
 * @returns 認証済みの利用者ID、またはnull
 */
async function getAuthenticatedUserId(): Promise<string | null> {
  const supabase = await createClient(); // サーバー用Supabaseクライアントを作る関数
  const { data, error } = await supabase.auth.getUser(); // ログイン中の利用者を取得するメソッド
  if (error || !data.user) {
    return null;
  }
  return data.user.id;
}

/**
 * 利用者が、通知を使えるクラブ(ACTIVEな所属かつクラブアプリが使えるプラン)に所属しているかを確認する。
 * @param userId 認証済みの利用者ID
 * @returns 所属している場合はtrue
 */
async function hasPushEligibleMembership(userId: string): Promise<boolean> {
  const memberships = await prisma.clubMembership.findMany({ // 所属を取得するPrismaメソッド
    where: { userId, status: "ACTIVE" },
    select: { club: { select: { planType: true } } },
  });
  return memberships.some((membership) =>
    hasClubFeature(membership.club.planType, "CLUB_APP"), // 機能の有効判定の関数
  );
}

/**
 * ブラウザーの受信登録を、ログイン中の利用者に結び付けて保存する。
 * @param rawSubscription ブラウザーから受け取った未検証の受信登録
 * @returns 成功時は登録のID
 */
export async function registerPushSubscription(
  rawSubscription: unknown,
): Promise<PushSubscriptionServiceResult<{ subscriptionId: string }>> {
  const userId = await getAuthenticatedUserId(); // ログイン中の利用者を返す関数
  if (!userId) {
    return { ok: false, reason: "UNAUTHENTICATED" };
  }
  const validation = validatePushSubscriptionInput(rawSubscription); // 入力検証の関数
  if (!validation.ok) {
    return { ok: false, reason: "INVALID" };
  }
  try {
    if (!(await hasPushEligibleMembership(userId))) { // 所属の確認関数
      return { ok: false, reason: "FORBIDDEN" };
    }
    const saved = await upsertClubPushSubscription({ // 保存関数
      userId,
      subscription: validation.value,
    });
    return { ok: true, subscriptionId: saved.id };
  } catch {
    // 詳細(endpoint・鍵を含み得る)は出さず、固定の分類だけを返す。
    return { ok: false, reason: "FAILED" };
  }
}

/**
 * この端末のendpointが、ログイン中の利用者の登録として保存済みかを確認する。
 * @param endpoint ブラウザーが持つ受信登録のendpoint
 * @returns 保存済みの場合は登録のID
 */
export async function checkPushSubscription(
  endpoint: unknown,
): Promise<PushSubscriptionServiceResult<{ subscriptionId: string | null }>> {
  const userId = await getAuthenticatedUserId(); // ログイン中の利用者を返す関数
  if (!userId) {
    return { ok: false, reason: "UNAUTHENTICATED" };
  }
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > 2048) {
    return { ok: false, reason: "INVALID" };
  }
  try {
    const subscriptionId = await findClubPushSubscriptionId({ userId, endpoint }); // 登録の検索関数
    return { ok: true, subscriptionId };
  } catch {
    return { ok: false, reason: "FAILED" };
  }
}

/**
 * ログイン中の利用者の、この端末の受信登録を削除する(通知の停止)。
 * @param endpoint ブラウザーが持つ受信登録のendpoint
 * @returns 削除できた場合(既に無い場合を含む)はok
 */
export async function removePushSubscription(
  endpoint: unknown,
): Promise<PushSubscriptionServiceResult> {
  const userId = await getAuthenticatedUserId(); // ログイン中の利用者を返す関数
  if (!userId) {
    return { ok: false, reason: "UNAUTHENTICATED" };
  }
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > 2048) {
    return { ok: false, reason: "INVALID" };
  }
  try {
    await deleteClubPushSubscriptionByEndpoint({ userId, endpoint }); // 削除関数
    return { ok: true };
  } catch {
    return { ok: false, reason: "FAILED" };
  }
}

/**
 * ログアウトする端末の受信登録を、IDで削除する。失敗してもログアウトは妨げない。
 * @param userId ログアウトする利用者のID
 * @param subscriptionId この端末の登録のID
 */
export async function removePushSubscriptionOnLogout(
  userId: string,
  subscriptionId: string,
): Promise<void> {
  try {
    await deleteClubPushSubscriptionById({ userId, id: subscriptionId }); // 削除関数
  } catch {
    // 削除できなくても、ログアウトを止めない。残った登録は配信時の所属確認で守る(後続粒度)。
  }
}
