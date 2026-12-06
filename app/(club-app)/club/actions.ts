// app/(club-app)/club/actions.ts
//supabaseログアウトアクション

"use server";

import "server-only";

import {
  redirect,
} from "next/navigation";

import {
  clearPushSubscriptionCookie,//【追加】受信登録IDのCookieを削除する関数
  readPushSubscriptionCookie,//【追加】この端末の受信登録IDをCookieから読む関数
} from "@/app/(club-app)/club/push-subscription-cookie";
import {
  DomainError,
} from "@/domain/shared/domain-error";
import {
  removePushSubscriptionOnLogout,//【追加】ログアウトする端末の受信登録を削除する関数
} from "@/src/application/club/push/push-subscription-service";
import {
  createClient,
} from "@/src/infrastructure/supabase/server";

/**
 * 現在のブラウザセッションだけをログアウトする。
 * 【追加】ログアウト前に、この端末の通知の受信登録を削除する(前の利用者の通知が届かないようにする)。
 */
export async function logoutAction(): Promise<void> {
  const supabase =
    await createClient();

  // 【追加】ログアウト後は利用者を特定できないため、先にこの端末の受信登録を削除する。失敗しても続行する。
  try {
    const subscriptionId = await readPushSubscriptionCookie(); // Cookieから登録IDを読む関数
    if (subscriptionId) {
      const { data: userData } = await supabase.auth.getUser(); // ログイン中の利用者を取得するメソッド
      if (userData.user) {
        await removePushSubscriptionOnLogout(userData.user.id, subscriptionId); // 受信登録を削除する関数
      }
      await clearPushSubscriptionCookie(); // Cookie削除の関数
    }
  } catch {
    // 通知の後始末に失敗しても、ログアウトは続行する。
  }

  const {
    error,
  } = await supabase.auth.signOut({
    scope: "local",//今使っているセッションのみログアウトする
  });

  if (error) {
    throw new DomainError(
      "EXTERNAL_SERVICE",
      "ログアウトできませんでした。もう一度お試しください。",
      {
        cause: error,
      },
    );
  }

  /*
   * redirect()は内部的に処理を終了するため、
   * try/catchの中へ入れない。
   */
  redirect("/club-login");
}