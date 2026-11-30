// src/infrastructure/supabase/club-join-auth.ts
// 参加リンクからの申請で使う、Supabase Authの操作(確認前のユーザーの作成・取り消し)。
// 確認メールは、Resendで送る。Supabaseのメールは、使わない。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.2)

import "server-only";

import { isAuthApiError } from "@supabase/supabase-js"; // Authサーバーのエラーかを判定する関数

import { normalizeEmail } from "@/domain/shared/email"; // メールアドレスを正規化する関数
import {
  createSupabaseAdminClient, // Auth管理操作用のService Roleクライアントを作る関数
} from "@/src/infrastructure/supabase/admin";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u; // 小文字UUIDの形式
const TOKEN_HASH_PATTERN = /^[A-Za-z0-9_-]{16,256}$/u; // 確認用トークンの安全な形式

/** 確認メールの確認前のAuthユーザーの作成結果。生のエラーは、返さない。 */
export type CreateClubJoinAuthUserResult =
  | {
      outcome: "CREATED"; // 作成できた
      authUserId: string; // 作成したAuthユーザーのid
      confirmationTokenHash: string; // メール確認に使うトークン(ハッシュ)。メールにだけ入れる
    }
  | { outcome: "EMAIL_EXISTS" } // 同じメールのAuthユーザーが、すでにいる
  | { outcome: "WEAK_PASSWORD" } // Authのパスワードの規則に合わない
  | { outcome: "FAILED" }; // それ以外の失敗

/**
 * 確認前のAuthユーザー(メール未確認・パスワード設定済み)を作る。
 * 既存のAuthユーザーは、変更しない(同じメールなら、EMAIL_EXISTSで終える)。
 * @param input 正規化済みのメールと、パスワード。
 * @returns 作成結果。作成後に結果を確認できなければ、作ったユーザーの取り消しを試みて、FAILEDを返す。
 */
export async function createUnconfirmedClubJoinAuthUser(input: {
  email: string; // 正規化済みのメールアドレス
  password: string; // パスワード(保存・ログへの出力はしない)
}): Promise<CreateClubJoinAuthUserResult> {
  const email = normalizeEmail(input.email); // メールを正規化する関数

  try {
    const supabase = createSupabaseAdminClient(); // 管理用クライアントを作る関数
    const { data, error } = await supabase.auth.admin.generateLink({ // リンクの生成と同時に、確認前のユーザーを作るAuth管理のメソッド
      type: "signup",
      email,
      password: input.password,
    });

    if (error) {
      if (isAuthApiError(error)) { // Authサーバーのエラーかを判定する関数
        if (error.code === "email_exists" || error.code === "user_already_exists") {
          return { outcome: "EMAIL_EXISTS" };
        }

        if (error.code === "weak_password") {
          return { outcome: "WEAK_PASSWORD" };
        }
      }

      return { outcome: "FAILED" };
    }

    const userId = data.user?.id;
    const tokenHash = data.properties?.hashed_token;
    const isExpected =//未確認でありAuthユーザーが作られた状態にあるかを検査する
      typeof userId === "string" &&
      UUID_PATTERN.test(userId) &&
      data.user.email !== undefined &&
      normalizeEmail(data.user.email) === email && // 要求したメールのユーザーであること
      !data.user.email_confirmed_at && // 確認前であること
      data.properties?.verification_type === "signup" &&
      typeof tokenHash === "string" &&
      TOKEN_HASH_PATTERN.test(tokenHash);

    if (!isExpected) {
      if (typeof userId === "string" && UUID_PATTERN.test(userId)) {
        await deleteUnconfirmedClubJoinAuthUser({ authUserId: userId, email }); // 結果を確認できない場合は、作ったユーザーを取り消す
      }

      return { outcome: "FAILED" };
    }

    return { outcome: "CREATED", authUserId: userId, confirmationTokenHash: tokenHash };
  } catch {
    return { outcome: "FAILED" }; // 原文・causeは、返さない
  }
}

/**
 * 確認前のAuthユーザーを、取り消す(削除する)。次の条件を、すべて満たす場合だけ削除する。
 * ・idとメールが一致する。・メールが未確認。・一度もログインしていない。
 * @param input 取り消すユーザーのidとメール。
 * @returns 削除したらtrue。条件に合わない・失敗したらfalse(理由は、返さない)。
 */
export async function deleteUnconfirmedClubJoinAuthUser(input: {
  authUserId: string; // 取り消すAuthユーザーのid
  email: string; // 期待するメール(正規化済み)
}): Promise<boolean> {
  if (!UUID_PATTERN.test(input.authUserId)) {
    return false;
  }

  try {
    const supabase = createSupabaseAdminClient(); // 管理用クライアントを作る関数
    const { data, error } = await supabase.auth.admin.getUserById(input.authUserId); // idでユーザーを取得するAuth管理のメソッド

    if (
      error ||
      !data.user ||
      data.user.id !== input.authUserId ||
      !data.user.email ||
      normalizeEmail(data.user.email) !== normalizeEmail(input.email) ||
      data.user.email_confirmed_at || // 確認済みなら、消さない
      data.user.last_sign_in_at // ログイン済みなら、消さない
    ) {
      return false;
    }

    const result = await supabase.auth.admin.deleteUser(input.authUserId); // ユーザーを削除するAuth管理のメソッド

    return !result.error;
  } catch {
    return false;
  }
}
