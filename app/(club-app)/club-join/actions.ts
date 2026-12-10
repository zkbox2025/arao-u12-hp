// app/(club-app)/club-join/actions.ts
// 参加リンクからの申請(保護者。未ログイン)のServer Action。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.2)

"use server";

import { cookies } from "next/headers"; // リクエストのCookieを読む関数
import { unstable_rethrow } from "next/navigation"; // 画面遷移用の例外を再送出する関数

import {
  buildClubJoinApplyFormValues, // 画面に戻してよい値(名前・メール)を取り出す関数
  validateClubJoinApplyForm, // 申請フォームを検証する関数
  type ClubJoinApplyActionState, // 申請フォームの結果の型
} from "@/domain/club/join/join-apply-form";
import {
  createRequestId, // 二重送信防止のrequestIdを作る関数
  isRequestId, // requestIdの形式を検査する関数
} from "@/domain/shared/request-id";
import { getRequestMeta } from "@/lib/security/request"; // 接続元のIP・User-Agentを取得する関数
import { applyClubJoin } from "@/src/application/club/join/apply-club-join"; // 申請を受け付ける関数
import {
  CLUB_JOIN_CONTEXT_COOKIE_NAME, // 参加リンクの背景データのCookie名
  parseClubJoinContext, // Cookieの値から背景データを復元する関数
} from "@/src/infrastructure/security/club-join-context";

const EXPIRED_FORM_MESSAGE = "フォームの有効期限が切れました。もう一度お試しください。";
const LINK_MESSAGE = "参加リンクを確認できません。運営者へ、新しいリンクを依頼してください。";
const RATE_LIMIT_MESSAGE =
  "短い時間に、申請が集中しています。しばらくしてから、もう一度お試しください。";
const LIMIT_REACHED_MESSAGE =
  "このリンクの申請の受付が、上限に達しています。運営者へ、ご連絡ください。";
const FAILURE_MESSAGE = "申請を受け付けられませんでした。時間をおいて、もう一度お試しください。";

/**
 * 画面へ返す、エラーの状態を作る。固定メッセージだけを使う。パスワードは、戻さない。
 * @param previousState 直前の状態(requestIdの引き継ぎに使う)。
 * @param values 画面に戻す値(名前・メール)。
 * @param formError フォーム全体のエラー。
 * @param fieldErrors 項目ごとのエラー。
 * @returns エラーの状態。
 */
function errorState(
  previousState: ClubJoinApplyActionState, // 申請フォームの結果の型
  values: ClubJoinApplyActionState["values"],
  formError: string | null,
  fieldErrors: ClubJoinApplyActionState["fieldErrors"] = {},
): ClubJoinApplyActionState {
  return {
    status: "error",
    values,
    fieldErrors,
    formError,
    requestId: isRequestId(previousState.requestId) ? previousState.requestId : createRequestId(), // 形式の検査 / 新しいrequestIdを作る関数
  };
}

/**
 * 参加リンクからの申請を受け付ける。
 * 入口の背景データ(Cookie)がないか、リンクが使えない場合は、固定メッセージで断る。
 * メールが登録済みの場合も、成功と同じ画面にする(アカウントの有無を、推測させない)。
 * @param previousState 直前の状態(requestIdの照合に使う)。
 * @param formData 送信されたフォーム(requestId・name・email・password)。
 * @returns 成功なら、確認メールの案内を表示する状態。失敗なら、固定メッセージ。
 */
export async function applyClubJoinAction(
  previousState: ClubJoinApplyActionState, // 申請フォームの結果の型
  formData: FormData,
): Promise<ClubJoinApplyActionState> {
  const values = buildClubJoinApplyFormValues(formData); // 画面に戻してよい値を取り出す関数
  const submittedRequestId = formData.get("requestId"); // フォームのリクエストIDの値を取り出す標準のメソッド

  if (!isRequestId(previousState.requestId) || submittedRequestId !== previousState.requestId) { // requestIdの照合(二重送信・古い画面の防止)
    return errorState(previousState, values, EXPIRED_FORM_MESSAGE);
  }

  const context = parseClubJoinContext( // Cookieの値から背景データを復元する関数
    (await cookies()).get(CLUB_JOIN_CONTEXT_COOKIE_NAME)?.value, // Cookieを読む関数
  );

  if (!context) {
    return errorState(previousState, values, LINK_MESSAGE);
  }

  const validation = validateClubJoinApplyForm({ // 申請フォームを検証する関数
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    agreed: formData.get("agreed"), // 【追加】規約への同意(チェックなしならnull)
  });

  if (!validation.success) {
    return errorState(previousState, values, null, validation.fieldErrors);
  }

  try {
    const meta = await getRequestMeta(); // 接続元のIP・User-Agentを取得する関数
    const result = await applyClubJoin({ // 申請を受け付ける関数
      clubSlug: context.clubSlug,
      tokenHash: context.tokenHash,
      ...validation.data,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    switch (result.outcome) {
      case "ACCEPTED":
        return {
          status: "success",
          values: { name: "", email: "", agreed: false }, // 入力を、画面に残さない
          fieldErrors: {},
          formError: null,
          data: { done: true },
          requestId: createRequestId(), // 新しいrequestIdを作る関数
        };
      case "LINK_UNAVAILABLE":
        return errorState(previousState, values, LINK_MESSAGE);
      case "RATE_LIMITED":
        return errorState(previousState, values, RATE_LIMIT_MESSAGE);
      case "LIMIT_REACHED":
        return errorState(previousState, values, LIMIT_REACHED_MESSAGE);
      case "WEAK_PASSWORD":
        return errorState(previousState, values, null, {
          password: ["このパスワードは使えません。別のパスワードにしてください。"],
        });
      case "FAILED":
        return errorState(previousState, values, FAILURE_MESSAGE);
      default: {
        const exhaustive: never = result; // 結果の種類が増えたら、型エラーにする
        return exhaustive;
      }
    }
  } catch (error) {
    unstable_rethrow(error); // 画面遷移の例外は、そのまま通す
    return errorState(previousState, values, FAILURE_MESSAGE); // 生のエラーは、画面に出さない
  }
}
