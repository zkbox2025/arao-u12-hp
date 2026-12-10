// app/(club-app)/club-join/page.tsx
// 参加リンクの入口ページ(保護者。未ログイン)。リンクが使えるときだけ、申請フォームを表示する。
// リンクの情報は、入口(proxy.ts)でCookieに移され、URLには残らない。

import { cookies } from "next/headers"; // リクエストのCookieを読む関数

import { hasClubFeature } from "@/domain/club/plan-features"; // プランで機能が使えるかを判定する関数
import {
  type ClubJoinApplyActionState, // 申請フォームの結果の型
} from "@/domain/club/join/join-apply-form";
import { createInitialActionState } from "@/domain/shared/action-state"; // 初期状態を作る関数
import {
  findUsableClubJoinLinkByTokenHash, // 使える参加リンクをDBから探す関数
} from "@/src/infrastructure/prisma/repositories/club-join-repository";
import {
  CLUB_JOIN_CONTEXT_COOKIE_NAME, // 参加リンクの背景データのCookie名
  parseClubJoinContext, // Cookieの値から背景データを復元する関数
} from "@/src/infrastructure/security/club-join-context";

import { ClubJoinApplyForm } from "./ClubJoinApplyForm"; // 申請フォーム

export const dynamic = "force-dynamic"; // Cookieを毎回確認するため、毎回描画する

/**
 * 参加リンクの入口ページ。リンクが使えないときは、理由を区別せず、固定の案内を表示する。
 * @returns 申請フォームまたは案内。
 */
export default async function ClubJoinPage() {
  const context = parseClubJoinContext( // Cookieの値から背景データを復元する関数
    (await cookies()).get(CLUB_JOIN_CONTEXT_COOKIE_NAME)?.value, // Cookieを読む関数
  );
  const link = context
    ? await findUsableClubJoinLinkByTokenHash({ tokenHash: context.tokenHash }) // 使える参加リンクを探す関数
    : null;
  const usable =
    context && link && link.clubSlug === context.clubSlug && hasClubFeature(link.planType, "CLUB_APP");

  if (!usable) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-md space-y-4 rounded-lg bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">参加リンクを確認できません</h1>
          <p className="text-sm leading-6 text-slate-700">
            リンクの有効期限が切れているか、無効になっている可能性があります。運営者へ、
            新しいリンクを依頼してください。
          </p>
        </section>
      </main>
    );
  }

  const initialState: ClubJoinApplyActionState = createInitialActionState({ // 初期状態を作る関数
    name: "",
    email: "",
    agreed: false,
  });

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <section className="mx-auto max-w-md space-y-5 rounded-lg bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">{link.clubName}への参加申し込み</h1>
        <p className="text-sm leading-6 text-slate-700">
          お名前・メールアドレス・パスワードを入力してください。確認メールのリンクを開くと、
          承認用の数字が表示されます。その数字を、運営者へ、お知らせください。
        </p>
        <ClubJoinApplyForm initialState={initialState} />
      </section>
    </main>
  );
}
