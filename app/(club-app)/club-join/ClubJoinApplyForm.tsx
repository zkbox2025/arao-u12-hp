// app/(club-app)/club-join/ClubJoinApplyForm.tsx
// 参加リンクからの申請フォーム(名前・メール・パスワード)。成功後は、確認メールの案内を表示する。

"use client";

import { useActionState, useId, useState } from "react"; // Server Actionの状態を扱うhook / 一意なIDを作るhook / 状態を持つhook

import {
  FieldErrorList, // 項目ごとのエラーを赤字で表示するコンポーネント
} from "@/app/(club-app)/club/admin/_components/FieldErrorList";
import {
  FormErrorAlert, // フォーム全体のエラーをアラートで表示するコンポーネント
} from "@/app/(club-app)/club/admin/_components/FormErrorAlert";
import {
  CLUB_PRIVACY_PATH, // プライバシーポリシーのパス
  CLUB_TERMS_PATH, // 利用規約のパス
} from "@/domain/club/legal/legal-paths";
import {
  CLUB_JOIN_PASSWORD_MIN_LENGTH, // パスワードの最小の長さの定数
  type ClubJoinApplyActionState, // 申請フォームの結果の型
} from "@/domain/club/join/join-apply-form";
import {
  CLUB_JOIN_EMAIL_MAX_LENGTH, // メールの文字数の上限の定数
  CLUB_JOIN_NAME_MAX_LENGTH, // 名前の文字数の上限の定数
} from "@/domain/club/join/join-policy";

import { applyClubJoinAction } from "./actions"; // 申請のServer Action

/** フォームの入力。 */
type Props = {
  initialState: ClubJoinApplyActionState; // 初期状態
};

/**
 * 参加リンクからの申請フォーム。
 * 成功したら、フォームの代わりに、確認メールの案内を表示する。
 * @param props 初期状態。
 * @returns フォームまたは案内。
 */
export function ClubJoinApplyForm({ initialState }: Props) {
  const [state, formAction, isPending] = useActionState(applyClubJoinAction, initialState); // 申請の状態
  const [showPassword, setShowPassword] = useState(false); // パスワードを表示するか
  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const agreedId = useId(); // 【追加】同意チェック欄のID

  if (state.status === "success" && state.data?.done) {
    return (
      <div role="status" className="space-y-3 rounded-lg border border-green-300 bg-green-50 p-4">
        <p className="font-bold text-green-900">確認メールを送りました。</p>
        <p className="text-sm leading-6 text-green-900">
          メールのリンクを開いて、メールアドレスを確認してください。迷惑メールのフォルダも、
          ご確認ください。メールが届かない場合は、入力したメールアドレスを、ご確認のうえ、
          しばらくしてからもう一度お試しください。
        </p>
        {/* 【追加】確認リンクの期限の案内 */}
        <p className="text-sm font-bold leading-6 text-green-900">
          確認メールのリンクは、1時間以内に開いてください。
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} aria-busy={isPending} className="space-y-5">
      <input type="hidden" name="requestId" value={state.requestId} />
      <FormErrorAlert message={state.formError} />

      <fieldset disabled={isPending} className="space-y-5">
        <legend className="sr-only">申請者の情報</legend>

        <div>
          <label htmlFor={nameId} className="block text-sm font-bold text-slate-900">
            お名前(保護者の方)
          </label>
          <input
            id={nameId}
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={CLUB_JOIN_NAME_MAX_LENGTH}
            defaultValue={state.values.name}
            key={`name-${state.status}-${state.values.name}`}
            aria-invalid={!!state.fieldErrors.name?.length}
            aria-describedby={state.fieldErrors.name?.length ? `${nameId}-error` : undefined}
            className="mt-2 w-full rounded-md border border-slate-300 px-3 py-3"
          />
          <FieldErrorList id={`${nameId}-error`} errors={state.fieldErrors.name} />
        </div>

        <div>
          <label htmlFor={emailId} className="block text-sm font-bold text-slate-900">
            メールアドレス
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={CLUB_JOIN_EMAIL_MAX_LENGTH}
            defaultValue={state.values.email}
            key={`email-${state.status}-${state.values.email}`}
            aria-invalid={!!state.fieldErrors.email?.length}
            aria-describedby={state.fieldErrors.email?.length ? `${emailId}-error` : undefined}
            className="mt-2 w-full rounded-md border border-slate-300 px-3 py-3"
          />
          <FieldErrorList id={`${emailId}-error`} errors={state.fieldErrors.email} />
        </div>

        <div>
          <label htmlFor={passwordId} className="block text-sm font-bold text-slate-900">
            パスワード
          </label>
          <input
            id={passwordId}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={CLUB_JOIN_PASSWORD_MIN_LENGTH}
            aria-invalid={!!state.fieldErrors.password?.length}
            aria-describedby={`${passwordId}-hint${state.fieldErrors.password?.length ? ` ${passwordId}-error` : ""}`}
            className="mt-2 w-full rounded-md border border-slate-300 px-3 py-3"
          />
          <p id={`${passwordId}-hint`} className="mt-2 text-sm text-slate-600">
            {CLUB_JOIN_PASSWORD_MIN_LENGTH}文字以上で、英字と数字を含めてください。
          </p>
          <FieldErrorList id={`${passwordId}-error`} errors={state.fieldErrors.password} />
          <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(event) => setShowPassword(event.currentTarget.checked)}
            />
            パスワードを表示する
          </label>
        </div>

        {/* 規約への同意。リンクは別タブで開き、入力中の内容を消さない */}
        <div>
          <div className="flex items-start gap-3 text-sm leading-7">
            <input
              id={agreedId}
              name="agreed"
              type="checkbox"
              required
              defaultChecked={state.values.agreed}
              key={`agreed-${state.status}-${state.values.agreed}`}
              aria-invalid={!!state.fieldErrors.agreed?.length}
              aria-describedby={state.fieldErrors.agreed?.length ? `${agreedId}-error` : undefined}
              className="mt-2"
            />
            <div>
              <a
                href={CLUB_TERMS_PATH}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-blue-700 underline"
              >
                利用規約
              </a>
              と
              <a
                href={CLUB_PRIVACY_PATH}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-blue-700 underline"
              >
                プライバシーポリシー
              </a>
              <label htmlFor={agreedId} className="ml-1">
                に同意する
              </label>
            </div>
          </div>
          <FieldErrorList id={`${agreedId}-error`} errors={state.fieldErrors.agreed} />
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-md bg-blue-600 px-4 py-3 text-sm font-bold text-white
          hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2
          focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
      >
        {isPending ? "送信中..." : "参加を申し込む"}
      </button>
    </form>
  );
}
