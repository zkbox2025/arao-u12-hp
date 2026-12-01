// app/(club-app)/club-join/status/page.tsx
// 申請の状況ページ(保護者。ログイン後)。承認待ちの間、運営者へ伝える数字を表示する。
// 本人の申請だけを表示する。クラブの情報は、表示しない(承認前は、クラブの中を見られない)。

import Link from "next/link"; // 画面を移動するリンクのコンポーネント

import {
  logoutAction, // 現在のブラウザーセッションだけをログアウトするAction
} from "@/app/(club-app)/club/actions";
import {
  formatClubDateTime, // 日時を日本時間の文字列にする関数
} from "@/domain/shared/date-time/club-date-time";
import {
  findLatestClubJoinRequestForAuthUser, // 本人の最新の申請を取得する関数
} from "@/src/infrastructure/prisma/repositories/club-join-repository";
import {
  getSignedInClubJoinUserId, // ログイン中のユーザーidをAuthに照会して返す関数
} from "@/src/infrastructure/supabase/club-join-confirm";

export const dynamic = "force-dynamic"; // 毎回、ログイン状態と申請の状態を確認する

/**
 * 申請の状況を表示する。未ログイン・申請なしは、固定の案内にする。
 * @returns 状況ページ。
 */
export default async function ClubJoinStatusPage() {
  const userId = await getSignedInClubJoinUserId(); // ログイン中のユーザーidをAuthに照会して返す関数
  const request = userId
    ? await findLatestClubJoinRequestForAuthUser({ authUserId: userId }) // 本人の最新の申請を取得する関数
    : null;

  if (!request) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-md space-y-4 rounded-lg bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">申請の状況</h1>
          <p className="text-sm leading-6 text-slate-700">
            申請を確認できません。申請したメールアドレスで、ログインしているか、ご確認ください。
          </p>
          <Link href="/club-login" className="text-sm font-bold text-blue-700 underline">
            ログイン画面へ
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <section className="mx-auto max-w-md space-y-5 rounded-lg bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">{request.clubName}への参加申し込み</h1>

        {request.status === "AWAITING_APPROVAL" && request.verificationCode ? (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-slate-700">
              次の数字を、運営者へ、LINEでお送りください(個別のトークを、おすすめします)。
              運営者が、数字を確認して、承認します。
            </p>
            <p
              aria-label="承認用の数字"
              className="rounded-lg border border-blue-200 bg-blue-50 py-6 text-center
                text-4xl font-bold tracking-widest text-blue-900"
            >
              {request.verificationCode}
            </p>
            {request.codeExpiresAt ? (
              <p className="text-sm text-slate-700">
                有効期限:{formatClubDateTime(request.codeExpiresAt, request.timeZone)}
              </p>
            ) : null}
          </div>
        ) : null}

        {request.status === "AWAITING_EMAIL_CONFIRMATION" ? (
          <p className="text-sm leading-6 text-slate-700">
            メールアドレスの確認が、まだ完了していません。届いた確認メールのリンクを、開いてください。
          </p>
        ) : null}

        {request.status === "APPROVED" ? (
          <p className="text-sm leading-6 text-slate-700">
            参加が承認されました。次のリンクから、クラブをご利用ください。
          </p>
        ) : null}

        {request.status === "APPROVED" ? (
          <Link href="/club/select" className="inline-block text-sm font-bold text-blue-700 underline">
            クラブへ進む
          </Link>
        ) : null}

        {request.status === "REJECTED" ? (
          <p className="text-sm leading-6 text-slate-700">
            この申請は、承認されませんでした。ご不明な点は、運営者へ、ご連絡ください。
          </p>
        ) : null}

        {request.status === "EXPIRED" ? (
          <p className="text-sm leading-6 text-slate-700">
            この申請の期限が切れました。運営者へ、新しい参加リンクを依頼して、申請し直してください。
          </p>
        ) : null}

        <form action={logoutAction /* 現在のブラウザーセッションだけをログアウトするAction */}>
          <button
            type="submit"
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium
              text-slate-700 hover:bg-slate-50"
          >
            ログアウト
          </button>
        </form>
      </section>
    </main>
  );
}
