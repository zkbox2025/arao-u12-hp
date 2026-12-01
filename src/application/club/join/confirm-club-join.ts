// src/application/club/join/confirm-club-join.ts
// 確認メールのボタン(POST)の処理。Authでメールを確認済みにして、6桁の数字を発行する。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.3)

import "server-only";

import {
  confirmClubJoinRequestEmail, // メール確認のボタンが押されたとき、数字を発行する(発行済みなら同じ数字を返す)関数
  findLatestClubJoinRequestForAuthUser, // 本人の最新の申請を取得する関数
} from "@/src/infrastructure/prisma/repositories/club-join-repository";
import {
  getSignedInClubJoinUserId, // ログイン中のユーザーidをAuthに照会して返す関数
  verifyClubJoinConfirmation, // 確認メールのトークンをAuthで検証する関数
} from "@/src/infrastructure/supabase/club-join-confirm";

/** 確認メールの処理の結果。理由の細部は、画面に出さない。 */
export type ConfirmClubJoinResult =
  | { outcome: "CONFIRMED" } // 数字を発行した、または発行済みだった(状況ページで数字を表示する)
  | { outcome: "ALREADY_SIGNED_IN" } // リンクは使用済みだが、本人がログイン中で、申請がある(状況ページへ進める)
  | { outcome: "EXPIRED" } // メール確認の期限、または数字の期限が切れている
  | { outcome: "LINK_INVALID" } // リンクが、使えない(使用済み・期限切れ・不正)
  | { outcome: "FAILED" }; // 想定外の失敗

/**
 * 確認メールのトークンで、メールを確認済みにして、数字を発行する。
 * トークンの検証は、Authが行う。数字の発行は、確認したユーザー本人の申請にだけ行う。
 * @param input 確認メールのトークン(ハッシュ)。
 * @returns 固定の結果。確認済みのユーザーのidや数字は、返さない(状況ページで本人だけが見る)。
 */
export async function confirmClubJoin(input: {
  tokenHash: string; // 確認メールのリンクにあった、Authの確認用トークン(ハッシュ)
}): Promise<ConfirmClubJoinResult> {
  const verified = await verifyClubJoinConfirmation(input.tokenHash); // 確認メールのトークンをAuthで検証する関数

  if (verified.outcome !== "VERIFIED") {
    // 使用済みのリンクを、もう一度開いた場合は、ログイン中の本人なら、状況ページへ案内する
    const signedInUserId = await getSignedInClubJoinUserId(); // ログイン中のユーザーidを返す関数
    const own = signedInUserId
      ? await findLatestClubJoinRequestForAuthUser({ authUserId: signedInUserId }) // 本人の最新の申請を取得する関数
      : null;

    return own ? { outcome: "ALREADY_SIGNED_IN" } : { outcome: "LINK_INVALID" };
  }

  const request = await findLatestClubJoinRequestForAuthUser({ // 本人の最新の申請を取得する関数
    authUserId: verified.authUserId,
  });

  if (!request) {
    return { outcome: "LINK_INVALID" }; // 申請のないユーザーには、何も発行しない
  }

  const result = await confirmClubJoinRequestEmail({ // 数字を発行する関数(申請とユーザーの一致を、DBで確認する)
    requestId: request.requestId,
    authUserId: verified.authUserId,
  });

  if (result.outcome === "ISSUED" || result.outcome === "ALREADY_ISSUED") {
    return { outcome: "CONFIRMED" };
  }

  if (result.outcome === "REJECTED") {
    return result.violation === "NOT_AWAITING_CONFIRMATION"
      ? { outcome: "ALREADY_SIGNED_IN" } // 承認済み・却下済みなど。状況ページで、いまの状態を、本人だけに見せる
      : { outcome: "EXPIRED" };
  }

  return result.outcome === "NOT_FOUND" ? { outcome: "LINK_INVALID" } : { outcome: "FAILED" };
}
