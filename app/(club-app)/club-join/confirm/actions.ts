// app/(club-app)/club-join/confirm/actions.ts
// 確認メールのボタン(POST)のServer Action。メールを確認済みにして、数字を発行する。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.3)

"use server";

import { cookies } from "next/headers"; // リクエストのCookieを読み書きする関数
import { redirect, unstable_rethrow } from "next/navigation"; // 画面を移動する関数 / 画面遷移用の例外を再送出する関数

import type { ActionState } from "@/domain/shared/action-state"; // アクションの状態の型
import { createRequestId, isRequestId } from "@/domain/shared/request-id"; // 二重送信防止のrequestIdを作る関数 / 形式を検査する関数
import { confirmClubJoin } from "@/src/application/club/join/confirm-club-join"; // 確認メールのボタンの処理(メール確認と数字の発行)をする関数
import {
  CLUB_JOIN_CONFIRM_COOKIE_NAME, // 確認メールの背景データのCookie名
  parseClubJoinConfirmContext, // Cookieの値から背景データを復元する関数
} from "@/src/infrastructure/security/club-join-confirm-context";

/** 確認ボタンの状態。画面に出すのは、固定メッセージだけ。 */
export type ClubJoinConfirmActionState = ActionState<Record<string, never>>;

const EXPIRED_FORM_MESSAGE = "フォームの有効期限が切れました。ページを開き直してください。";
const LINK_MESSAGE =
  "確認リンクを使えません。メールのリンクを、もう一度、開いてください。それでも進めない場合は、運営者へ、ご連絡ください。";
const EXPIRED_MESSAGE =
  "確認の期限が切れました。お手数ですが、運営者へ、新しい参加リンクを依頼して、申請し直してください。";
const FAILURE_MESSAGE = "確認を完了できませんでした。時間をおいて、もう一度お試しください。";

/**
 * 画面へ返す、エラーの状態を作る。
 * @param previousState 直前の状態(requestIdの引き継ぎに使う)。
 * @param formError 固定のメッセージ。
 * @returns エラーの状態。
 */
function errorState(
  previousState: ClubJoinConfirmActionState, // 確認ボタンの状態の型
  formError: string,
): ClubJoinConfirmActionState {
  return {
    status: "error",
    values: {},
    fieldErrors: {},
    formError,
    requestId: isRequestId(previousState.requestId) ? previousState.requestId : createRequestId(), // 形式の検査 / 新しいrequestIdを作る関数
  };
}

/**
 * 確認メールのボタンを処理する。成功したら、状況ページへ移動する(数字は、そこで表示する)。
 * @param previousState 直前の状態(requestIdの照合に使う)。
 * @param formData 送信されたフォーム(requestIdのみ)。
 * @returns 失敗した場合の、固定メッセージの状態。成功した場合は、移動するので、戻らない。
 */
export async function confirmClubJoinAction(
  previousState: ClubJoinConfirmActionState, // 確認ボタンの状態の型
  formData: FormData,
): Promise<ClubJoinConfirmActionState> {
  const submittedRequestId = formData.get("requestId"); // フォームの値を取り出す標準のメソッド

  if (!isRequestId(previousState.requestId) || submittedRequestId !== previousState.requestId) { // requestIdの照合(二重送信・古い画面の防止)
    return errorState(previousState, EXPIRED_FORM_MESSAGE);
  }

  const cookieStore = await cookies(); // Cookieを読み書きする関数
  const context = parseClubJoinConfirmContext( // Cookieの値から背景データを復元する関数
    cookieStore.get(CLUB_JOIN_CONFIRM_COOKIE_NAME)?.value, // Cookieを読む関数
  );

  if (!context) {
    return errorState(previousState, LINK_MESSAGE);
  }

  try {
    const result = await confirmClubJoin({ tokenHash: context.tokenHash }); // 確認メールのボタンの処理をする関数

    if (result.outcome === "CONFIRMED" || result.outcome === "ALREADY_SIGNED_IN") {
      cookieStore.delete(CLUB_JOIN_CONFIRM_COOKIE_NAME); // 使い終わったトークンを、Cookieから消す
      redirect("/club-join/status"); // 申請の状況ページへ移動する(tryの中でも、unstable_rethrowで通す)
    }

    if (result.outcome === "EXPIRED") {
      return errorState(previousState, EXPIRED_MESSAGE);
    }

    return errorState(
      previousState,
      result.outcome === "LINK_INVALID" ? LINK_MESSAGE : FAILURE_MESSAGE,
    );
  } catch (error) {
    unstable_rethrow(error); // 画面遷移の例外は、そのまま通す
    return errorState(previousState, FAILURE_MESSAGE); // 生のエラーは、画面に出さない
  }
}
