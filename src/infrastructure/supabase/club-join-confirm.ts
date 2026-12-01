// src/infrastructure/supabase/club-join-confirm.ts
// 参加申請の確認メールのトークンを、Authで検証する。成功すると、本人のログインのセッションが、できる。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.3)

import "server-only";

import { createClient } from "@/src/infrastructure/supabase/server"; // Cookie付きのSupabaseクライアントを作る関数

/** UUID(小文字・ハイフン区切り)の形式。 */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** 確認メールのトークンの検証結果。生のエラーは、返さない。 */
export type VerifyClubJoinConfirmationResult =
  | { outcome: "VERIFIED"; authUserId: string } // 確認できた。メールは、確認済みになった
  | { outcome: "INVALID" }; // 期限切れ・使用済み・不正など(理由は区別しない)

/**
 * 確認メールのトークン(ハッシュ)を、Authで検証して、メールを確認済みにする。
 * 成功すると、ログインのセッションのCookieが、設定される(Server Action内で呼ぶこと)。
 * @param tokenHash 確認メールのリンクにあった、Authの確認用トークン(ハッシュ)。
 * @returns 確認できたユーザーid。失敗は、理由を含まない INVALID。
 */
export async function verifyClubJoinConfirmation(
  tokenHash: string,
): Promise<VerifyClubJoinConfirmationResult> {
  try {
    const supabase = await createClient(); // Cookie付きのSupabaseクライアントを作る関数
    const { data, error } = await supabase.auth.verifyOtp({ // トークンを検証して、メールを確認済みにするAuthのメソッド
      token_hash: tokenHash,
      type: "signup",
    });
    const user = data.user;

    if (
      error ||
      !user ||
      typeof user.id !== "string" ||
      !UUID_PATTERN.test(user.id) ||
      !user.email_confirmed_at
    ) {
      return { outcome: "INVALID" };
    }

    return { outcome: "VERIFIED", authUserId: user.id };
  } catch {
    return { outcome: "INVALID" }; // 生のエラーは、ログ・画面に出さない
  }
}

/**
 * いまログインしているAuthユーザーのidを、Authに照会して返す(Cookieの値だけを、信用しない)。
 * @returns ユーザーid。未ログインならnull。
 */
export async function getSignedInClubJoinUserId(): Promise<string | null> {
  try {
    const supabase = await createClient(); // Cookie付きのSupabaseクライアントを作る関数
    const { data, error } = await supabase.auth.getUser(); // Authにセッションを問い合わせるメソッド

    if (error || !data.user || !UUID_PATTERN.test(data.user.id)) {
      return null;
    }

    return data.user.id;
  } catch {
    return null;
  }
}
