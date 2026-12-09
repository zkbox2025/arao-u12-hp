// app/(club-app)/club/[clubSlug]/admin/members/ClubJoinLinkPanel.tsx
// OWNER用の「参加リンク」エリア。発行(URL・QRコード)と無効化を行う。

"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react"; // 【修正】Server Actionの状態を扱うhook / 入力欄への参照を持つhook / 状態を持つhook

import {
  FormErrorAlert, // フォーム全体のエラーをアラートで表示するコンポーネント
} from "@/app/(club-app)/club/admin/_components/FormErrorAlert";

import type {
  ClubJoinLinkActionState, // 参加リンク操作の結果の型
} from "./join-link-actions";

/** 参加リンクエリアの入力。 */
type Props = {
  activeLink: { expiresAtLabel: string } | null; // 現在使えるリンク(なければnull)。URLは再表示できない
  issueInitialState: ClubJoinLinkActionState; // 発行の初期状態
  revokeInitialState: ClubJoinLinkActionState; // 無効化の初期状態
  issueAction: (
    previousState: ClubJoinLinkActionState,
    formData: FormData,
  ) => Promise<ClubJoinLinkActionState>; // 発行のServer Action(クラブは束縛済み)
  revokeAction: (
    previousState: ClubJoinLinkActionState,
    formData: FormData,
  ) => Promise<ClubJoinLinkActionState>; // 無効化のServer Action(クラブは束縛済み)
};

/** 【追加】確認ダイアログの種類。issue=新しく発行、revoke=無効化。 */
type ConfirmKind = "issue" | "revoke";

/**
 * 参加リンクの発行・無効化のエリア。
 * 発行の直後だけ、URLとQRコードを表示する(生トークンは保存されないため、再表示できない)。
 * @param props 現在のリンクの状態と、操作のAction。
 * @returns 参加リンクのエリア。
 */
export function ClubJoinLinkPanel({
  activeLink,
  issueInitialState,
  revokeInitialState,
  issueAction,
  revokeAction,
}: Props) {
  const urlInputRef = useRef<HTMLInputElement>(null); // 【追加】URLの入力欄への参照(コピーの代替手段で使う)
  const [issuedHidden, setIssuedHidden] = useState(false); // 【追加】無効化したため、発行直後の表示を隠すか
  const [copyMessage, setCopyMessage] = useState<string | null>(null); // コピー結果の表示
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null); // 【修正】開いている確認ダイアログの種類(閉じていればnull)
  const issueFormRef = useRef<HTMLFormElement>(null); // 【追加】発行フォームへの参照(確認後に送信する)
  const revokeFormRef = useRef<HTMLFormElement>(null); // 【追加】無効化フォームへの参照(確認後に送信する)
  const confirmDialogRef = useRef<HTMLDialogElement>(null); // 【追加】確認ダイアログへの参照
  const cancelButtonRef = useRef<HTMLButtonElement>(null); // 【追加】キャンセルボタンへの参照(開いた直後の初期フォーカス)
  const issueButtonRef = useRef<HTMLButtonElement>(null); // 【追加】発行ボタンへの参照(閉じた後にフォーカスを戻す)
  const revokeButtonRef = useRef<HTMLButtonElement>(null); // 【追加】無効化ボタンへの参照(閉じた後にフォーカスを戻す)
  const confirmTitleId = useId(); // 【追加】ダイアログの見出しのid

  /**
   * 【追加】発行のActionを包み、新しい発行の成功で、発行直後の表示を再び出す。
   * @param previousState 直前の状態。
   * @param formData 送信されたフォーム。
   * @returns 発行の結果。
   */
  async function issueWithReset(
    previousState: ClubJoinLinkActionState, // 参加リンク操作の状態の型
    formData: FormData,
  ): Promise<ClubJoinLinkActionState> {
    const result = await issueAction(previousState, formData); // 発行のServer Action

    if (result.status === "success") {
      setIssuedHidden(false);
      setCopyMessage(null);
    }

    return result;
  }

  /**
   * 【追加】無効化のActionを包み、成功したら、発行直後の表示(URL・QR)を隠す。
   * @param previousState 直前の状態。
   * @param formData 送信されたフォーム。
   * @returns 無効化の結果。
   */
  async function revokeWithHide(
    previousState: ClubJoinLinkActionState, // 参加リンク操作の状態の型
    formData: FormData,
  ): Promise<ClubJoinLinkActionState> {
    const result = await revokeAction(previousState, formData); // 無効化のServer Action

    if (result.status === "success") {
      setIssuedHidden(true);
    }

    return result;
  }

  const [issueState, issueFormAction, isIssuing] = useActionState(issueWithReset, issueInitialState); // 発行の状態
  const [revokeState, revokeFormAction, isRevoking] = useActionState(revokeWithHide, revokeInitialState); // 無効化の状態

  const issued =
    issueState.status === "success" && !issuedHidden ? issueState.data : undefined; // 【修正】発行直後の情報(無効化後は隠す)
  const revokedAfterIssue = revokeState.status === "success" && !issued; // 無効化の成功を表示するか

  /**
   * 【追加】確認ダイアログを開いている間、モーダル表示にして、閉じたらボタンへフォーカスを戻す。
   */
  useEffect(() => { // ダイアログの表示を、状態に合わせるhook
    if (!confirmKind) {
      return;
    }
    const dialog = confirmDialogRef.current; // ダイアログ要素
    const returnTarget =
      confirmKind === "issue" ? issueButtonRef.current : revokeButtonRef.current; // 閉じた後に戻すボタン
    dialog?.showModal(); // モーダルで開く標準のメソッド
    cancelButtonRef.current?.focus(); // 押し間違いを防ぐため、キャンセルから始める
    return () => {
      dialog?.close(); // 閉じる標準のメソッド
      if (returnTarget?.isConnected) {
        returnTarget.focus();
      }
    };
  }, [confirmKind]);

  /**
   * 【修正】確認で実行を押したとき、ダイアログを閉じて、発行または無効化を送信する。
   */
  function confirmAction() {
    const kind = confirmKind; // 押された時点の種類
    setConfirmKind(null);
    if (kind === "issue") {
      issueFormRef.current?.requestSubmit(); // フォームを送信する標準のメソッド
    } else if (kind === "revoke") {
      revokeFormRef.current?.requestSubmit(); // フォームを送信する標準のメソッド
    }
  }

  /**
   * 【修正】参加リンクのURLを、クリップボードへコピーする。
   * httpの画面などで、標準のAPIが使えないときは、入力欄を選択して、従来の方法でコピーする。
   * @param url コピーするURL。
   */
  async function copyUrl(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url); // クリップボードに書く標準のAPI(httpsかlocalhostだけ)
      setCopyMessage("コピーしました。");
      return;
    } catch {
      // 次の代替手段へ進む
    }

    try {
      const input = urlInputRef.current; // URLの入力欄

      if (input) {
        input.focus();
        input.select(); // 入力欄の文字を選択する標準のメソッド

        if (document.execCommand("copy")) { // 選択中の文字をコピーする従来の標準の関数
          setCopyMessage("コピーしました。");
          return;
        }
      }
    } catch {
      // 失敗の案内へ進む
    }

    setCopyMessage("コピーできませんでした。URLを選択してコピーしてください。");
  }

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-slate-700">
        このリンクをグループLINEに貼ると、保護者が自分で参加を申請できます。申請は、
        あなたの承認で確定します。リンクは、新しく発行すると、前のリンクが使えなくなります。
      </p>

      <FormErrorAlert message={issueState.formError ?? revokeState.formError} />

      {issued ? (
        <div className="space-y-3 rounded-lg border border-green-300 bg-green-50 p-4">
          <p className="text-sm font-bold text-green-900">
            参加リンクを発行しました。この画面を閉じると、URLは再表示できません。
          </p>
          <input
            ref={urlInputRef}
            type="text"
            readOnly
            value={issued.url}
            aria-label="参加リンクのURL"
            onFocus={(event) => event.currentTarget.select()}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-3 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void copyUrl(issued.url)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-bold
                text-slate-700 hover:bg-slate-50 focus-visible:outline-2
                focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              URLをコピー
            </button>
            {copyMessage ? (
              <span role="status" className="text-sm text-slate-700">{copyMessage}</span>
            ) : null}
          </div>
          <p className="text-sm text-slate-700">有効期限:{issued.expiresAtLabel}</p>
          <svg
            role="img"
            aria-label="参加リンクのQRコード"
            viewBox={`0 0 ${issued.qr.viewBoxSize} ${issued.qr.viewBoxSize}`}
            className="h-56 w-56 rounded-md bg-white"
            shapeRendering="crispEdges"
          >
            <rect width="100%" height="100%" fill="#ffffff" />
            <path d={issued.qr.path} fill="#000000" />
          </svg>
        </div>
      ) : activeLink ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
          使えるリンクがあります(有効期限:{activeLink.expiresAtLabel})。
          セキュリティのため、URLは再表示できません。必要なら、新しく発行してください。
        </p>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-700">
          {revokedAfterIssue ? "参加リンクを無効にしました。" : "使える参加リンクはありません。"}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <form ref={issueFormRef} action={issueFormAction} aria-busy={isIssuing}>
          <input type="hidden" name="requestId" value={issueState.requestId} />
          <button
            ref={issueButtonRef}
            type="button" // 【修正】直接送信せず、確認ダイアログを開く
            onClick={() => setConfirmKind("issue")}
            disabled={isIssuing || isRevoking}
            className="rounded-md bg-blue-600 px-4 py-3 text-sm font-bold text-white
              hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2
              focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
          >
            {isIssuing ? "発行中..." : "参加リンクを新しく発行する"}
          </button>
        </form>

        {activeLink || issued ? (
          <form ref={revokeFormRef} action={revokeFormAction} aria-busy={isRevoking}>
            <input type="hidden" name="requestId" value={revokeState.requestId} />
            <button
              ref={revokeButtonRef}
              type="button" // 【修正】直接送信せず、確認ダイアログを開く
              onClick={() => setConfirmKind("revoke")}
              disabled={isIssuing || isRevoking}
              className="rounded-md border border-red-300 bg-white px-4 py-3 text-sm font-bold
                text-red-700 hover:bg-red-50 focus-visible:outline-2
                focus-visible:outline-offset-2 focus-visible:outline-red-600
                disabled:cursor-wait disabled:opacity-60"
            >
              {isRevoking ? "無効化中..." : "このリンクを無効にする"}
            </button>
          </form>
        ) : null}
      </div>

      {/* 【修正】押し間違いを防ぐ、発行・無効化の確認ダイアログ */}
      {confirmKind ? (
        <dialog
          ref={confirmDialogRef}
          aria-modal="true"
          aria-labelledby={confirmTitleId}
          tabIndex={-1}
          onCancel={(event) => { // Escキーで閉じる処理
            event.preventDefault();
            setConfirmKind(null);
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl p-5 backdrop:bg-black/50"
        >
          <h2 id={confirmTitleId} className="text-lg font-bold">
            {confirmKind === "issue"
              ? "参加リンクを新しく発行しますか？"
              : "参加リンクを無効にしますか？"}
          </h2>
          {confirmKind === "issue" ? (
            <div className="mt-4 space-y-2 text-sm leading-7">
              {activeLink || issued ? (
                <>
                  <p className="font-bold text-red-700">
                    新しく発行すると、今のリンクは、すぐに使えなくなります。
                  </p>
                  <p>
                    LINEなどで、すでに今のリンクを送っている場合は、まだ申請していない人が、
                    登録できなくなります。新しく発行する場合は、新しいリンクを送り直してください。
                  </p>
                  <p>すでに申請した人の確認と承認は、これまでどおり続けられます。</p>
                </>
              ) : (
                <p>新しい参加リンクを発行します。発行の直後だけ、URLとQRコードが表示されます。</p>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-2 text-sm leading-7">
              <p>
                無効にすると、このリンクからは、新しく参加を申請できなくなります。
                まだ申請していない人は、登録できなくなります。
              </p>
              <p>すでに申請した人の、確認と承認は、これまでどおり続けられます。</p>
              <p>無効にしたリンクは、元に戻せません。必要なときは、新しく発行してください。</p>
            </div>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button
              ref={cancelButtonRef}
              type="button"
              onClick={() => setConfirmKind(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700
                hover:bg-slate-50"
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={confirmAction}
              className={`rounded-lg px-4 py-2 font-bold text-white ${
                confirmKind === "issue" && !(activeLink || issued)
                  ? "bg-blue-700 hover:bg-blue-800"
                  : "bg-red-700 hover:bg-red-800"
              }`}
            >
              {confirmKind === "issue" ? "新しく発行する" : "無効にする"}
            </button>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
