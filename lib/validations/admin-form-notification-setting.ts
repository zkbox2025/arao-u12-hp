// lib/validations/admin-form-notification-setting.ts
// メール通知設定フォームのバリデーション

import type { FormType } from "@/types/prisma";

const FORM_TYPES = ["CONTACT", "SESSION_APPLICATION"] as const;


export function parseFormType(value: string): FormType | null {
  // 【修正】FormTypeに値が増えても(参加リンクの回数制限用)、メール通知設定の対象は2種類のまま
  if ((FORM_TYPES as readonly string[]).includes(value)) {
    return value as FormType;
  }

  return null;
}

//メールアドレスを１行ずつ分解して配列に変換する関数
// 例：生のテキストであることを分かりやすくした名前
export function parseEmailsText(emailsString: string) {
  return emailsString
    .split(/\r?\n/)
    .map((email) => email.trim())
    .filter(Boolean);
}



export function validateEmails(emails: string[]) {

if (emails.length === 0) {
  return "通知先メールアドレスを1件以上入力してください。";
}

  if (emails.length > 5) {
    return "通知先メールアドレスは5件までにしてください。";
  }

  //形式が違うメールアドレスを探す
  const invalidEmail = emails.find((email) => {
    return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  });

  //形式が違うメールアドレスをエラー文と一緒に返す
  if (invalidEmail) {
    return `メールアドレスの形式が正しくありません：${invalidEmail}`;
  }

    // 大文字小文字の違いだけの同じメールアドレスも重複として扱う
  const uniqueEmails = new Set(emails.map((email) => email.toLowerCase()));//すべてのメアドを小文字にしてnew Setにより重複を削る

  if (uniqueEmails.size !== emails.length) {//重複を削った後の数と元々のメアドの数を比較して同じではなければ、以下のエラーを投げる
    return "同じメールアドレスが重複しています。";
  }

  return "";
}