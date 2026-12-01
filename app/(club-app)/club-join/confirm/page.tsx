// app/(club-app)/club-join/confirm/page.tsx
// 確認メールのリンクを開いた画面(保護者)。ボタンを押すまで、何も確定しない。
// リンクのトークンは、入口(proxy.ts)でCookieに移され、URLには残らない。

import { cookies } from "next/headers"; // リクエストのCookieを読む関数

import { createInitialActionState } from "@/domain/shared/action-state"; // 初期状態を作る関数
import {
  CLUB_JOIN_CONFIRM_COOKIE_NAME, // 確認メールの背景データのCookie名
  parseClubJoinConfirmContext, // Cookieの値から背景データを復元する関数
} from "@/src/infrastructure/security/club-join-confirm-context";

import { ConfirmForm } from "./ConfirmForm"; // 「登録を送信する」ボタンのフォーム

export const dynamic = "force-dynamic"; // Cookieを毎回確認するため、毎回描画する

/**
 * 確認メールのリンクを開いた画面。リンクが使えないときは、固定の案内を表示する。
 * @returns 確認ボタンまたは案内。
 */
export default async function ClubJoinConfirmPage() {
  const context = parseClubJoinConfirmContext( // Cookieの値から背景データを復元する関数
    (await cookies()).get(CLUB_JOIN_CONFIRM_COOKIE_NAME)?.value, // Cookieを読む関数
  );

  if (!context) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-md space-y-4 rounded-lg bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">確認リンクを使えません</h1>
          <p className="text-sm leading-6 text-slate-700">
            リンクの有効期限が切れているか、すでに使われている可能性があります。メールのリンクを、
            もう一度、開いてください。それでも進めない場合は、運営者へ、ご連絡ください。
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <section className="mx-auto max-w-md space-y-5 rounded-lg bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">参加の申し込みを確認します</h1>
        <p className="text-sm leading-6 text-slate-700">
          下のボタンを押すと、メールアドレスの確認が完了し、運営者へ伝える数字が表示されます。
        </p>
        <ConfirmForm initialState={createInitialActionState({})} />
      </section>
    </main>
  );
}
