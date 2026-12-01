// app/(club-app)/club/[clubSlug]/admin/members/join-request-actions.ts
// OWNERが、参加申請を承認・却下するServer Action。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.4)

"use server";

import { notFound, unstable_rethrow } from "next/navigation"; // 404表示の関数 / 画面遷移用の例外を再送出する関数

import {
  requireClubAppOwnerAccess, // OWNERかつアプリが使えるクラブかを、サーバーで確認する関数
} from "@/app/(club-app)/club/club-app-authorization";
import {
  revalidateClubMemberPaths, // メンバー管理ページなどのキャッシュを再検証する関数
} from "@/app/(club-app)/club/revalidate-club-paths";
import type {
  ActionState, // Server Actionの結果(状態)の型
} from "@/domain/shared/action-state";
import {
  createRequestId, // 二重送信防止のrequestIdを作る関数
  isRequestId, // requestIdの形式を検査する関数
} from "@/domain/shared/request-id";
import {
  approveClubJoinRequestWithNotice, // 申請を承認し、登録完了メールを送る関数
} from "@/src/application/club/join/approve-club-join-request";
import {
  rejectClubJoinRequest, // 申請を却下するRepository関数
} from "@/src/infrastructure/prisma/repositories/club-join-repository";

/** 承認・却下の成功時に、画面へ返す固定の結果。 */
export type ClubJoinDecisionData = {
  decision: "APPROVED" | "REJECTED"; // 承認した / 却下した
  noticeFailed: boolean; // 承認で、登録完了メールを送れなかった(受付できなかった)か
};

/** 承認・却下の結果の型。 */
export type ClubJoinDecisionActionState = ActionState<
  Record<string, never>, // 入力欄はない
  never, // 項目ごとのエラーはない
  ClubJoinDecisionData // 成功時だけ返す情報
>;

const EXPIRED_FORM_MESSAGE =
  "フォームの有効期限が切れました。ページを再読み込みしてください。";
const UNAVAILABLE_MESSAGE =
  "この申請は、すでに処理されたか、期限が切れています。一覧を再読み込みしてください。";
const AUTH_MESSAGE =
  "申請者のメールアドレスの確認を、確認できませんでした。時間をおいて、もう一度お試しください。";
const CONFLICT_MESSAGE =
  "このメールアドレスは、すでに別のアカウントとして登録されています。承認できません。開発者へ、ご連絡ください。";
const MEMBER_MESSAGE = "この人は、すでに、このクラブの会員です。";
const FAILURE_MESSAGE = "処理を完了できませんでした。時間をおいてもう一度お試しください。";

/**
 * 画面へ返す、エラーの状態を作る。固定メッセージだけを使う。
 * @param requestId 直前の状態のrequestId。
 * @param message 画面に出す固定メッセージ。
 * @returns エラーの状態。
 */
function errorState(
  requestId: unknown, // 直前のrequestId(不正なら作り直す)
  message: string,
): ClubJoinDecisionActionState {
  return {
    status: "error",
    values: {},
    fieldErrors: {},
    formError: message,
    requestId: isRequestId(requestId) ? requestId : createRequestId(), // 形式の検査 / 新しいrequestIdを作る関数
  };
}

/**
 * 成功の状態を作る。
 * @param data 画面へ返す固定の結果。
 * @returns 成功の状態(次の操作のための新しいrequestIdつき)。
 */
function successState(data: ClubJoinDecisionData): ClubJoinDecisionActionState {
  return {
    status: "success",
    values: {},
    fieldErrors: {},
    formError: null,
    data,
    requestId: createRequestId(), // 次の操作のための新しいrequestId
  };
}

/**
 * フォームから、requestId(二重送信の防止)と申請idを、取り出して検査する。
 * @param previousRequestId 直前の状態のrequestId。
 * @param formData 送信されたフォーム。
 * @returns 申請id。requestIdの不一致・形式の不正ならnull。
 */
function readJoinRequestId(
  previousRequestId: unknown, // 直前の状態のrequestId
  formData: FormData, // 送信されたフォームの型
): string | null {
  const requestId = formData.get("requestId"); // 承認や却下に使うリクエストID
  const joinRequestId = formData.get("joinRequestId");//申請レコードのID

  if (
    !isRequestId(previousRequestId) || // requestIdの形式を検査する関数
    requestId !== previousRequestId ||
    typeof joinRequestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(joinRequestId) // UUIDの形式を検査する正規表現
  ) {
    return null;
  }

  return joinRequestId;
}

/**
 * 参加申請を承認する。会員(MEMBER・ACTIVE)を作り、登録完了のメールを送る。
 * @param clubSlug URLのクラブ識別子(権限の根拠にはせず、サーバーのOWNER認可で確認する)。
 * @param previousState 直前の状態(requestIdの照合に使う)。
 * @param formData 送信されたフォーム(requestId・joinRequestId)。
 * @returns 成功なら固定の結果。失敗なら固定メッセージ。
 */
export async function approveClubJoinRequestAction(
  clubSlug: string,
  previousState: ClubJoinDecisionActionState, // 承認・却下の結果の型
  formData: FormData,
): Promise<ClubJoinDecisionActionState> {
  const access = await requireClubAppOwnerAccess(clubSlug); // OWNER・アプリ利用可を確認する関数
  const joinRequestId = readJoinRequestId(previousState.requestId, formData); // requestIdと申請idを検査する関数

  if (!joinRequestId) {
    return errorState(previousState.requestId, EXPIRED_FORM_MESSAGE);
  }

  try {
    const result = await approveClubJoinRequestWithNotice({ // 申請を承認し、登録完了メールを送る関数
      clubId: access.club.id, // サーバーで認可済みのクラブ(クライアントの値ではない)
      actorMembershipId: access.membership.id,
      requestId: joinRequestId,
    });

    if (result.outcome === "ACTOR_NOT_ACTIVE_OWNER") {
      notFound(); // 取得中にOWNER資格を失った場合
    }

    revalidateClubMemberPaths(access.club.slug); // 再検証する関数

    if (result.outcome === "APPROVED") {
      return successState({ decision: "APPROVED", noticeFailed: result.notice === "FAILED" });
    }

    const message =
      result.outcome === "AUTH_NOT_VERIFIED"
        ? AUTH_MESSAGE
        : result.outcome === "IDENTITY_CONFLICT"
          ? CONFLICT_MESSAGE
          : result.outcome === "ALREADY_MEMBER"
            ? MEMBER_MESSAGE
            : UNAVAILABLE_MESSAGE;

    return errorState(previousState.requestId, message);
  } catch (error) {
    unstable_rethrow(error); // notFoundなどの画面遷移の例外は、そのまま通す
    return errorState(previousState.requestId, FAILURE_MESSAGE); // 生のエラーは、画面に出さない
  }
}

/**
 * 参加申請を却下する。数字は無効になる。
 * @param clubSlug URLのクラブ識別子(権限の根拠にはせず、サーバーのOWNER認可で確認する)。
 * @param previousState 直前の状態(requestIdの照合に使う)。
 * @param formData 送信されたフォーム(requestId・joinRequestId)。
 * @returns 成功なら固定の結果。失敗なら固定メッセージ。
 */
export async function rejectClubJoinRequestAction(
  clubSlug: string,
  previousState: ClubJoinDecisionActionState, // 承認・却下の結果の型
  formData: FormData,
): Promise<ClubJoinDecisionActionState> {
  const access = await requireClubAppOwnerAccess(clubSlug); // OWNER・アプリ利用可を確認する関数
  const joinRequestId = readJoinRequestId(previousState.requestId, formData); // requestIdと申請idを検査する関数

  if (!joinRequestId) {
    return errorState(previousState.requestId, EXPIRED_FORM_MESSAGE);
  }

  try {
    const result = await rejectClubJoinRequest({ // 申請を却下するRepository関数
      clubId: access.club.id, // サーバーで認可済みのクラブ(クライアントの値ではない)
      actorMembershipId: access.membership.id,
      requestId: joinRequestId,
    });

    if (result.outcome === "ACTOR_NOT_ACTIVE_OWNER") {
      notFound(); // 取得中にOWNER資格を失った場合
    }

    revalidateClubMemberPaths(access.club.slug); // 再検証する関数

    return result.outcome === "REJECTED"
      ? successState({ decision: "REJECTED", noticeFailed: false })
      : errorState(previousState.requestId, UNAVAILABLE_MESSAGE);
  } catch (error) {
    unstable_rethrow(error); // notFoundなどの画面遷移の例外は、そのまま通す
    return errorState(previousState.requestId, FAILURE_MESSAGE); // 生のエラーは、画面に出さない
  }
}
