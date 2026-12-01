// app/(club-app)/club-join/confirm/ConfirmForm.tsx
// 確認メールのリンクを開いた画面の、「登録を送信する」ボタン。

"use client";

import { useActionState } from "react"; // Server Actionの状態を扱うhook

import {
  FormErrorAlert, // フォーム全体のエラーをアラートで表示するコンポーネント
} from "@/app/(club-app)/club/admin/_components/FormErrorAlert";

import {
  confirmClubJoinAction, // 確認メールのボタンを処理するServer Action
  type ClubJoinConfirmActionState, // 確認ボタンの状態の型
} from "./actions";

/** 確認ボタンの入力。 */
type Props = {
  initialState: ClubJoinConfirmActionState; // 初期状態
};

/**
 * 「登録を送信する」ボタンのフォーム。押すと、メールが確認され、状況ページへ移動する。
 * @param props 初期状態。
 * @returns フォーム。
 */
export function ConfirmForm({ initialState }: Props) {
  const [state, formAction, isPending] = useActionState(confirmClubJoinAction, initialState); // 確認の状態

  return (
    <form action={formAction} aria-busy={isPending} className="space-y-4">
      <input type="hidden" name="requestId" value={state.requestId} />
      <FormErrorAlert message={state.formError} />
      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-md bg-blue-600 px-4 py-3 text-sm font-bold text-white
          hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2
          focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
      >
        {isPending ? "送信中..." : "登録を送信する"}
      </button>
    </form>
  );
}
