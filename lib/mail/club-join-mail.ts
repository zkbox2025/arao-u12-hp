// lib/mail/club-join-mail.ts
// 参加リンクからの申請で送るメール(確認メール・登録済みの案内)の本文作成と、Resendへの送信依頼。
//承認済みの登録完了メールも含む
// 設計:docs/implementation/phases/member-join-link-plan.md(5.2)

import "server-only";

import { randomUUID } from "node:crypto"; // 試行ごとの一意なIDを作るNode標準の関数

import { formatClubDateTime } from "@/domain/shared/date-time/club-date-time"; // 日時をクラブのタイムゾーンの表示にする関数
import { normalizeEmail } from "@/domain/shared/email"; // メールアドレスを正規化する関数

import { buildMailFrom, resend } from "./resend"; // 送信元の表示名つきアドレスを作る関数 / Resendのクライアント

/** メール本文の型。 */
export type ClubJoinEmail = {
  to: string; // 宛先
  subject: string; // 件名
  text: string; // テキスト本文
  html: string; // HTML本文
};

/** Resendへの送信依頼の結果。受付成功と、配送完了は、別。 */
export type ClubJoinEmailSendResult =
  | { outcome: "ACCEPTED" } // Resendが受け付けた(配送の完了ではない)
  | { outcome: "REJECTED" } // 4xxで明確に拒否された
  | { outcome: "UNKNOWN" }; // タイムアウト・5xxなどで、結果が不明

/**
 * 空白・改行を1つの空白にそろえる。
 * @param value 整える文字列。
 * @returns 1行の文字列。
 */
function singleLine(value: string): string {
  return value.replace(/\s+/gu, " ").trim(); // 連続する空白を1つにする標準の文字列関数
}

/**
 * HTMLに入れる文字列の、特殊文字を置き換える。
 * @param value 置き換える文字列。
 * @returns 安全な文字列。
 */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * リンクのURLを検証する(httpまたはhttps・認証情報なし・改行なし)。
 * @param value 検証するURL。
 * @returns 正規化したURL。
 */
function safeUrl(value: string): string {
  const url = new URL(value); // URLを解析する標準のコンストラクタ

  if (
    /[\r\n]/u.test(value) ||
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password
  ) {
    throw new Error("Invalid mail URL");
  }

  return url.toString();
}

/**
 * 確認メールの本文を作る。
 * @param input 宛先・名前・クラブ名・確認ページのURL・確認の期限・タイムゾーン。
 * @returns 件名・テキスト・HTML。
 */
export function buildClubJoinConfirmationEmail(input: {
  email: string; // 宛先のメール
  name: string; // 申請者の名前
  clubName: string; // クラブ名
  confirmationUrl: string; // メール確認ページのURL
  confirmationExpiresAt: Date; // 確認の期限
  timeZone: string; // クラブのタイムゾーン
}): ClubJoinEmail {
  const name = singleLine(input.name) || "申請者";
  const clubName = singleLine(input.clubName);
  const url = safeUrl(input.confirmationUrl); // URLを検証する関数
  const deadline = `確認の期限:${formatClubDateTime(input.confirmationExpiresAt, input.timeZone)}(${input.timeZone})`; // 日時を表示にする関数
  const lead = "参加のお申し込みを受け付けました。次のリンクを開いて、メールアドレスを確認してください。";
  const linkLabel = "メールアドレスを確認する";
  const openSoon = "このリンクは、申請から1時間以内に開いてください。"; // 【追加】期限の案内
  const notice =
    "このメールに心当たりがない場合は、リンクを開かずに、破棄してください。リンクを開いても、運営者の承認までは、クラブの情報は見られません。";

  return {
    to: normalizeEmail(input.email), // メールを正規化する関数
    subject: `【${clubName}】メールアドレスの確認`,
    text: [`${name} 様`, "", lead, "", linkLabel, url, "", openSoon, deadline, notice].join("\n"), // 【修正】期限の案内を追加 / 配列を改行で連結する関数
    html: [
      `<p>${escapeHtml(name)} 様</p>`,
      `<p>${escapeHtml(lead)}</p>`,
      `<p><a href="${escapeHtml(url)}">${escapeHtml(linkLabel)}</a></p>`,
      `<p><strong>${escapeHtml(openSoon)}</strong></p>`, // 【追加】HTMLの特殊文字を置き換える関数
      `<p>${escapeHtml(deadline)}</p>`,
      `<p>${escapeHtml(notice)}</p>`,
    ].join("\n"),
  };
}

/**
 * 「このメールアドレスは、登録済みです」の案内メールの本文を作る。
 * 画面の表示は、新規の場合と同じにするため(アカウントの有無を、画面から推測させない)、案内は、メールで行う。
 * @param input 宛先・クラブ名。
 * @returns 件名・テキスト・HTML。
 */
export function buildClubJoinAlreadyRegisteredEmail(input: {
  email: string; // 宛先のメール
  clubName: string; // クラブ名
}): ClubJoinEmail {
  const clubName = singleLine(input.clubName);
  const lead =
    "参加のお申し込みを受け付けましたが、このメールアドレスは、すでに登録されています。";
  const guide =
    "クラブへの参加を希望される場合は、運営者に、このメールアドレスへの招待を依頼してください。招待メールから、参加できます。";
  const notice = "このメールに心当たりがない場合は、破棄してください。何も操作する必要はありません。";

  return {
    to: normalizeEmail(input.email), // メールを正規化する関数
    subject: `【${clubName}】参加のお申し込みについて`,
    text: [lead, "", guide, "", notice].join("\n"),
    html: [lead, guide, notice].map((line) => `<p>${escapeHtml(line)}</p>`).join("\n"),
  };
}

/**
 * Resendへ、メールの送信を依頼する。生のエラーは、返さない。
 * @param email 本文。
 * @param clubName 送信元の表示名に使うクラブ名。
 * @param idempotencyKey 同じ依頼の重複を防ぐキー。
 * @returns 受付・拒否・不明のいずれか。受付は、配送の完了ではない。
 */
async function sendEmail(
  email: ClubJoinEmail, // メール本文の型
  clubName: string,
  idempotencyKey: string,
): Promise<ClubJoinEmailSendResult> {
  try {
    const response = await resend.emails.send( // Resendへ送信を依頼する外部サービスのメソッド
      {
        from: buildMailFrom(clubName), // 表示名つきの送信元を作る関数
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
      },
      { idempotencyKey },
    );

    if (!response.error && response.data?.id) {
      return { outcome: "ACCEPTED" };
    }

    const statusCode = response.error?.statusCode;

    if (
      typeof statusCode === "number" &&
      statusCode >= 400 &&
      statusCode < 500 &&
      statusCode !== 408 &&
      statusCode !== 409 &&
      response.error?.name !== "application_error"
    ) {
      return { outcome: "REJECTED" }; // 明確な拒否だけを、失敗にする
    }
  } catch {
    // 通信切断でも、配送済みの可能性があるため、結果不明にする
  }

  return { outcome: "UNKNOWN" };
}

/**
 * 確認メールの送信を依頼する。
 * @param input 本文の入力と、申請のid(重複防止のキーに使う)。
 * @returns 受付・拒否・不明のいずれか。
 */
export async function sendClubJoinConfirmationEmail(
  input: Parameters<typeof buildClubJoinConfirmationEmail>[0] & {//確認メールの本文を作る関数に渡すのと同じデータ一式とリクエストIDを引数とする
    requestId: string; // 申請のid
  },
): Promise<ClubJoinEmailSendResult> {
  const email = buildClubJoinConfirmationEmail(input); // 本文を作る関数

  return sendEmail(email, input.clubName, `club-join-confirmation/${input.requestId}`); // 送信を依頼する関数
}

/**
 * 「登録済み」の案内メールの送信を依頼する。回数の制限は、呼び出し側(申請の回数制限)で行う。
 * @param input 宛先・クラブ名。
 * @returns 受付・拒否・不明のいずれか。
 */
export async function sendClubJoinAlreadyRegisteredEmail(
  input: Parameters<typeof buildClubJoinAlreadyRegisteredEmail>[0],//「登録済み」の案内メールの本文を作る関数に渡すのと同じデータ一式とリクエストIDを引数とする
): Promise<ClubJoinEmailSendResult> {
  const email = buildClubJoinAlreadyRegisteredEmail(input); // 本文を作る関数

  return sendEmail(email, input.clubName, `club-join-existing/${randomUUID()}`); // 送信を依頼する関数(試行ごとに一意)
}

/**
 * 登録完了(承認済み)のメールの本文を作る。
 * @param input 宛先・名前・クラブ名・ログインページのURL。
 * @returns 件名・テキスト・HTML。
 */
export function buildClubJoinApprovedEmail(input: {
  email: string; // 宛先のメール
  name: string; // 申請者の名前
  clubName: string; // クラブ名
  loginUrl: string; // ログインページのURL
}): ClubJoinEmail {
  const name = singleLine(input.name) || "申請者";
  const clubName = singleLine(input.clubName);
  const url = safeUrl(input.loginUrl); // URLを検証する関数
  const lead = `${clubName}への参加が承認されました。次のリンクから、申請したメールアドレスとパスワードで、ログインしてください。`;
  const linkLabel = "ログインする";
  const notice = "このメールに心当たりがない場合は、破棄してください。";

  return {
    to: normalizeEmail(input.email), // メールを正規化する関数
    subject: `【${clubName}】参加が承認されました`,
    text: [`${name} 様`, "", lead, "", linkLabel, url, "", notice].join("\n"),
    html: [
      `<p>${escapeHtml(name)} 様</p>`,
      `<p>${escapeHtml(lead)}</p>`,
      `<p><a href="${escapeHtml(url)}">${escapeHtml(linkLabel)}</a></p>`,
      `<p>${escapeHtml(notice)}</p>`,
    ].join("\n"),
  };
}

/**
 * 登録完了(承認済み)のメールの送信を依頼する。ベストエフォート(失敗しても、承認は取り消さない)。
 * @param input 本文の入力と、申請のid(重複防止のキーに使う)。
 * @returns 受付・拒否・不明のいずれか。受付は、配送の完了ではない。
 */
export async function sendClubJoinApprovedEmail(
  input: Parameters<typeof buildClubJoinApprovedEmail>[0] & {//登録完了メールの本文を作る関数に渡すのと同じデータ一式と申請のidを引数とする
    requestId: string; // 申請のid
  },
): Promise<ClubJoinEmailSendResult> {
  const email = buildClubJoinApprovedEmail(input); // 本文を作る関数

  return sendEmail(email, input.clubName, `club-join-approved/${input.requestId}`); // 送信を依頼する関数(同じ申請の再送を防ぐキー)
}
