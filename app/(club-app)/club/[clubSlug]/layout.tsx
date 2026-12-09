// app/(club-app)/club/[clubSlug]/layout.tsx
//クラブ運営アプリのログイン後のレイアウト

import type {
  Metadata,//ページのmetadataの型
} from "next";
import type {
  ReactNode,
} from "react";

import {
  notFound,
} from "next/navigation";

import {
  requireClubAppAccess,
} from "@/app/(club-app)/club/club-app-authorization";//アプリを使えるかの確認関数

import {
  findActiveClubMemberships,//ユーザーのアクティブなクラブメンバーシップを取得する関数
} from "@/app/(club-app)/club/find-active-club-memberships";

import {
  getAppEnabledMemberships,//クラブ運営アプリが使える会員のみに絞り込む関数
} from "@/domain/club/club-login-destination";

import {
  ClubFeatureUnavailableError,
} from "@/domain/club/plan-features";//アプリが利用できない場合の表示関数

import {
  CLUB_APP_MANIFEST_PATH,//クラブアプリのmanifestの配信パス
} from "@/domain/club/account/club-app-manifest";
import {
  getAddToHomeScreenKeys,//案内の利用者・ログインの印(ハッシュ)を作る関数
} from "@/src/application/club/account/get-add-to-home-screen-keys";

import {
  ClubAppBadgeSync,//【追加】アイコンの未読バッジを最新にするComponent
} from "./_components/ClubAppBadgeSync";
import {
  ClubAppNoticeBanners,//【修正】ホーム画面への追加・通知の受け取りの案内の帯を、1つだけ選んで表示するComponent
} from "./_components/ClubAppNoticeBanners";
import {
  ClubFooter,
} from "./_components/ClubFooter";
import {
  PushSubscriptionRestorer,//【追加】以前有効にした端末の受信登録を、静かに復元するComponent
} from "./_components/PushSubscriptionRestorer";
import {
  ClubHeader,
} from "./_components/ClubHeader";

/**
 * クラブアプリの画面だけに、ホーム画面用のmanifestとiOS用の設定を付ける。
 * 既存HP(app/(public)など)にはmanifestを付けない。
 */
export const metadata: Metadata = {
  manifest: CLUB_APP_MANIFEST_PATH, // manifestへのlink
  appleWebApp: {
    capable: true, // iOSでWebアプリとして開く設定
    title: "ARAO U-12", // iOSのホーム画面に出す名前
    statusBarStyle: "default", // iOSのステータスバーの表示
  },
};

type Props = {
  children: ReactNode;

  params: Promise<{
    clubSlug: string;
  }>;
};

export default async function ClubAppLayout({
  children,
  params,
}: Props) {
  const {
    clubSlug,
  } = await params;//URLからclubSlugを読み取る

  //以下戻り値が変わっても対応できる形にしている
  //typeof requireClubAppAccessは権限チェック関数の方を調べる
  //ReturnTypeは最終的な戻り値の方を抜き出す
  let context: Awaited<
    ReturnType<
      typeof requireClubAppAccess
    >
  >;

  try {
    context =
      await requireClubAppAccess(
        clubSlug,
      );
  } catch (error) {
    /*
     * MembershipはあるがCLUB_APPを利用できない
     * プランの場合、クラブ情報を詳しく公開せず404にする。
     */
    if (//もしエラーがプラン制限だった場合は４０４を投げる
      error instanceof
      ClubFeatureUnavailableError
    ) {
      notFound();
    }

    /*
     * redirect()やその他のエラーは、
     * Next.jsまたは上位のerror boundaryへ渡す。
     */
    throw error;//その他のエラーである場合はエラーを投げる
  }

   /*
   * このユーザーがACTIVEで所属している
   * 全Membershipを取得する。
   */
  // 【修正】所属の取得と、案内の印の作成は互いに独立なので、同時に行う。
  const [
    activeMemberships,
    addToHomeScreenKeys,
  ] = await Promise.all([
    findActiveClubMemberships(//ユーザーのアクティブなクラブメンバーシップを取得する関数
      context.userId,
    ),
    getAddToHomeScreenKeys(//ハッシュ化した印を作る関数
      context.userId,
    ),
  ]);

  /*
   * ACTIVE Membershipのうち、
   * CLUB_APPを利用できるクラブだけに絞る。
   */
  const appEnabledMemberships =
    getAppEnabledMemberships(//クラブ運営アプリが使える会員のみに絞り込む関数
      activeMemberships,
    );

  /*
   * 利用可能クラブが2件以上の場合だけ
   * クラブ切替ボタンを表示する。
   */
  const canSwitchClub =
    appEnabledMemberships.length >
    1;

  return (
    <div className="min-h-screen bg-slate-50">
      <ClubHeader
        clubName={
          context.club.name
        }
        clubSlug={
    context.club.slug
  }
        canSwitchClub={
          canSwitchClub
        }
      />

           <main
        className="mx-auto max-w-3xl px-4 py-4"
        style={{
          paddingBottom:
            "calc(144px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        {addToHomeScreenKeys ? (
          <ClubAppNoticeBanners
            userKey={addToHomeScreenKeys.userKey}
            loginKey={addToHomeScreenKeys.loginKey}
            addToHomeScreenHelpHref={`/club/${encodeURIComponent(context.club.slug)}/help#add-to-home-screen`}
            pushHelpHref={`/club/${encodeURIComponent(context.club.slug)}/help#notification-settings`}
          />
        ) : null}
        {/* 【追加】再ログイン時の受信登録の復元(画面表示なし) */}
        {addToHomeScreenKeys ? (
          <PushSubscriptionRestorer userKey={addToHomeScreenKeys.userKey} />
        ) : null}
        {/* 【追加】アイコンの未読バッジの同期(画面表示なし) */}
        <ClubAppBadgeSync />
        {children}
      </main>

      <ClubFooter
  clubSlug={clubSlug}
/>
    </div>
  );
}