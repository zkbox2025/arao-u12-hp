// app/(club-app)/club/[clubSlug]/admin/members/ClubJoinRequestList.tsx
// OWNER用の「参加の承認待ち」の一覧。LINEで届いた数字と、見比べて、承認・却下する。

"use client";

import { useActionState, useState } from "react"; // Server Actionの状態を扱うhook / 状態を持つhook

import {
  FormErrorAlert, // フォーム全体のエラーをアラートで表示するコンポーネント
} from "@/app/(club-app)/club/admin/_components/FormErrorAlert";

import type {
  ClubJoinDecisionActionState, // 承認・却下の結果の型
  ClubJoinDecisionData, // 承認・却下の成功時の固定の結果の型
} from "./join-request-actions";

/** 一覧の1行の表示用データ(日時は、表示用の文字列にしてある)。 */
export type ClubJoinRequestListItem = {
  id: string; // 申請のid
  name: string; // 保護者の名前
  email: string; // メールアドレス(OWNERだけに表示する)
  verificationCode: string; // 6桁の数字
  issuedAtLabel: string; // 数字の発行日時の表示
  expiresAtLabel: string; // 数字の期限の表示
};

/** 承認・却下のServer Action(クラブは束縛済み)の型。 */
type DecisionAction = (
  previousState: ClubJoinDecisionActionState,
  formData: FormData,
) => Promise<ClubJoinDecisionActionState>;

/** 一覧の入力。 */
type Props = {
  requests: ClubJoinRequestListItem[]; // 承認待ちの申請
  initialState: ClubJoinDecisionActionState; // 承認・却下の初期状態
  approveAction: DecisionAction; // 承認のServer Action
  rejectAction: DecisionAction; // 却下のServer Action
};

/** 一行の入力。 */
type RowProps = {
  request: ClubJoinRequestListItem; // 申請
  initialState: ClubJoinDecisionActionState; // 承認・却下の初期状態
  approveAction: DecisionAction; // 承認のServer Action
  rejectAction: DecisionAction; // 却下のServer Action
  onDecided: (data: ClubJoinDecisionData) => void; // 成功したときに、結果を一覧へ伝える関数
};

/**
 * 申請1件の行。承認と却下のボタンを持つ。
 * @param props 申請と、操作のAction。
 * @returns 一覧の1行。
 */
function RequestRow({ request, initialState, approveAction, rejectAction, onDecided }: RowProps) {
  /**
   * 承認のActionを包み、成功したら、結果を一覧へ伝える(行は、再検証で消えるため)。
   * @param previousState 直前の状態。
   * @param formData 送信されたフォーム。
   * @returns 承認の結果。
   */
  async function approveWithNotice(
    previousState: ClubJoinDecisionActionState, // 承認・却下の結果の型
    formData: FormData,
  ): Promise<ClubJoinDecisionActionState> {
    const result = await approveAction(previousState, formData); // 承認のServer Action

    if (result.status === "success" && result.data) {
      onDecided(result.data);
    }

    return result;
  }

  /**
   * 却下のActionを包み、成功したら、結果を一覧へ伝える。
   * @param previousState 直前の状態。
   * @param formData 送信されたフォーム。
   * @returns 却下の結果。
   */
  async function rejectWithNotice(
    previousState: ClubJoinDecisionActionState, // 承認・却下の結果の型
    formData: FormData,
  ): Promise<ClubJoinDecisionActionState> {
    const result = await rejectAction(previousState, formData); // 却下のServer Action

    if (result.status === "success" && result.data) {
      onDecided(result.data);
    }

    return result;
  }

  const [approveState, approveFormAction, isApproving] = useActionState(approveWithNotice, initialState); // 承認の状態
  const [rejectState, rejectFormAction, isRejecting] = useActionState(rejectWithNotice, initialState); // 却下の状態
  const busy = isApproving || isRejecting; // どちらかの処理中か

  return (
    <li className="space-y-3 rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="font-bold text-slate-900">{request.name}</p>
          <p className="text-sm text-slate-700">{request.email}</p>
        </div>
        <p
          aria-label="承認用の数字"
          className="rounded-md bg-blue-50 px-4 py-2 text-2xl font-bold tracking-widest text-blue-900"
        >
          {request.verificationCode}
        </p>
      </div>
      <p className="text-xs text-slate-600">
        数字の発行:{request.issuedAtLabel} / 期限:{request.expiresAtLabel}
      </p>
      <FormErrorAlert message={approveState.formError ?? rejectState.formError} />
      <div className="flex flex-wrap gap-3">
        <form action={approveFormAction} aria-busy={isApproving}>
          <input type="hidden" name="requestId" value={approveState.requestId} />
          <input type="hidden" name="joinRequestId" value={request.id} />
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-bold text-white
              hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2
              focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
          >
            {isApproving ? "承認中..." : "承認する"}
          </button>
        </form>
        <form
          action={rejectFormAction}
          aria-busy={isRejecting}
          onSubmit={(event) => {
            if (!window.confirm("この申請を却下します。よろしいですか?")) { // 確認のダイアログを出す標準の関数
              event.preventDefault(); // 送信を止める標準のメソッド
            }
          }}
        >
          <input type="hidden" name="requestId" value={rejectState.requestId} />
          <input type="hidden" name="joinRequestId" value={request.id} />
          <button
            type="submit"
            disabled={busy}
            className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-bold
              text-red-700 hover:bg-red-50 focus-visible:outline-2
              focus-visible:outline-offset-2 focus-visible:outline-red-600
              disabled:cursor-wait disabled:opacity-60"
          >
            {isRejecting ? "却下中..." : "却下する"}
          </button>
        </form>
      </div>
    </li>
  );
}

/**
 * 承認待ちの一覧。直前の操作の結果を、上に表示する。
 * @param props 申請の一覧と、操作のAction。
 * @returns 一覧。
 */
export function ClubJoinRequestList({ requests, initialState, approveAction, rejectAction }: Props) {
  const [result, setResult] = useState<ClubJoinDecisionData | null>(null); // 直前の操作の結果

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-slate-700">
        保護者から、LINEで届いた数字と、下の数字を、見比べて、一致する申請を承認してください。
        心当たりのない申請は、却下してください。
      </p>

      {result ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm font-bold text-green-900"
        >
          {result.decision === "APPROVED"
            ? result.noticeFailed
              ? "承認しました。登録完了のメールを、送れなかった可能性があります。保護者へ、直接、お知らせください。"
              : "承認しました。登録完了のメールを、送りました。"
            : "却下しました。"}
        </p>
      ) : null}

      {requests.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-700">
          承認待ちの申請は、ありません。
        </p>
      ) : (
        <ul className="grid gap-3">
          {requests.map((request) => (
            <RequestRow
              key={request.id}
              request={request}
              initialState={initialState}
              approveAction={approveAction}
              rejectAction={rejectAction}
              onDecided={setResult}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
