// domain/club/join/join-apply-form.ts
// 参加リンクからの申請フォーム(名前・メール・パスワード)の入力値の検証。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.2)

import type {
  ActionState, // Server Actionの結果(状態)の型
  FieldErrors, // 項目ごとのエラーの型
} from "@/domain/shared/action-state";

import {
  CLUB_JOIN_EMAIL_MAX_LENGTH, // メールの文字数の上限の定数
  CLUB_JOIN_NAME_MAX_LENGTH, // 名前の文字数の上限の定数
  validateClubJoinApplicant, // 名前・メールを検証・正規化する関数
} from "./join-policy";

/** パスワードの最小の長さ。既存の初回設定(WELCOME_PASSWORD_MIN_LENGTH)と同じ。 */
export const CLUB_JOIN_PASSWORD_MIN_LENGTH = 8;

/** パスワードの最大の長さ(極端に長い入力を、Authへ送らない)。 */
export const CLUB_JOIN_PASSWORD_MAX_LENGTH = 72;

/** 申請フォームの項目名。 */
export type ClubJoinApplyField = "name" | "email" | "password" | "agreed"; // 【修正】規約への同意を追加

/** 申請フォームの、画面に戻してよい値(パスワードは、戻さない)。 */
export type ClubJoinApplyFormValues = {
  name: string; // 保護者の名前
  email: string; // メールアドレス
  agreed: boolean; // 【追加】規約・プライバシーポリシーへの同意(エラーで戻したときも、チェックを保つ)
};

/** 成功時に画面へ返す情報。申請の有無(既存のメールか)は、含めない。 */
export type ClubJoinApplyDone = {
  done: true; // 確認メールの案内を表示する
};

/** 申請フォームのServer Actionの結果の型。 */
export type ClubJoinApplyActionState = ActionState<
  ClubJoinApplyFormValues, // 画面に戻す値
  ClubJoinApplyField, // 項目名
  ClubJoinApplyDone // 成功時の情報
>;

/** 申請フォームの検証結果。 */
export type ClubJoinApplyValidationResult =
  | { success: true; data: { name: string; email: string; password: string } } // 正規化済みの値
  | { success: false; fieldErrors: FieldErrors<ClubJoinApplyField> }; // 項目ごとのエラー

/**
 * フォームの生の値から、画面に戻してよい値だけを取り出す(パスワードは、取り出さない)。
 * @param formData 送信されたフォーム。
 * @returns 名前・メール(文字列でなければ空)・同意(チェックされていればtrue)。
 */
export function buildClubJoinApplyFormValues(
  formData: FormData, // フォームの標準の型
): ClubJoinApplyFormValues {
  const name = formData.get("name"); // フォームの値を取り出す標準のメソッド
  const email = formData.get("email");

  return {
    name: typeof name === "string" ? name.slice(0, CLUB_JOIN_NAME_MAX_LENGTH) : "",
    email: typeof email === "string" ? email.slice(0, CLUB_JOIN_EMAIL_MAX_LENGTH) : "",
    agreed: formData.get("agreed") !== null, // 【追加】チェックされたときだけ値が送られる
  };
}

/**
 * 申請フォームの入力値を、検証する。理由は、項目ごとの固定メッセージだけ。
 * @param input 名前・メール・パスワード・同意(未検証の値)。
 * @returns 成功なら正規化済みの値。失敗なら項目ごとのエラー。
 */
export function validateClubJoinApplyForm(input: {
  name: unknown;
  email: unknown;
  password: unknown;
  agreed: unknown; // 【追加】規約・プライバシーポリシーへの同意(チェックされた値)
}): ClubJoinApplyValidationResult {
  const fieldErrors: FieldErrors<ClubJoinApplyField> = {};
  const name = typeof input.name === "string" ? input.name : "";
  const email = typeof input.email === "string" ? input.email : "";
  const password = input.password;
  const applicant = validateClubJoinApplicant({ name, email }); // 名前・メールを検証・正規化する関数

  if (!applicant.success) {
    if (name.normalize("NFKC").trim().length === 0) {//半角・全角スペースを除いて０であった場合
      fieldErrors.name = ["名前を入力してください。"];
    } else if (validateClubJoinApplicant({ name, email: "a@example.test" }).success === false) {
      fieldErrors.name = [`名前は${CLUB_JOIN_NAME_MAX_LENGTH}文字以内で、改行などを含めずに入力してください。`];
    }

    if (validateClubJoinApplicant({ name: "a", email }).success === false) {
      fieldErrors.email = ["メールアドレスを正しい形式で入力してください。"];
    }
  }

  if (typeof password !== "string" || password.length === 0) {
    fieldErrors.password = ["パスワードを入力してください。"];
  } else if (password.length < CLUB_JOIN_PASSWORD_MIN_LENGTH) {
    fieldErrors.password = [`パスワードは${CLUB_JOIN_PASSWORD_MIN_LENGTH}文字以上で入力してください。`];
  } else if (password.length > CLUB_JOIN_PASSWORD_MAX_LENGTH) {
    fieldErrors.password = [`パスワードは${CLUB_JOIN_PASSWORD_MAX_LENGTH}文字以内で入力してください。`];
  } else if (!/[A-Za-z]/u.test(password) || !/[0-9]/u.test(password)) {
    fieldErrors.password = ["パスワードは英字と数字を含めて入力してください。"];
  }

  // 【追加】同意がなければ、送信させない(画面のチェック欄を回避した送信も、ここで断る)
  if (input.agreed === null || input.agreed === undefined || input.agreed === false) {
    fieldErrors.agreed = ["利用規約とプライバシーポリシーへの同意が必要です。"];
  }

  if (!applicant.success || Object.keys(fieldErrors).length > 0 || typeof password !== "string") {
    return { success: false, fieldErrors };
  }

  return {
    success: true,
    data: { name: applicant.data.name, email: applicant.data.email, password },
  };
}
