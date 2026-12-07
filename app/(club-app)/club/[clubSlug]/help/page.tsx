// app/(club-app)/club/[clubSlug]/help/page.tsx
// ヘルプ・使い方（ホーム画面への追加方法・通知の設定方法）。クラブアプリを利用できる全ての役割が閲覧できる

import {
  requireClubAppAccess,//クラブアプリを使える会員かを確認する関数
} from "@/app/(club-app)/club/club-app-authorization";
import {
  getAddToHomeScreenKeys,//【追加】利用者ごとの印(ハッシュ)を作る関数
} from "@/src/application/club/account/get-add-to-home-screen-keys";
import Link from "next/link";

import {
  PushNotificationSettings,//【追加】通知の設定方法と設定ボタンのComponent
} from "@/app/(club-app)/club/[clubSlug]/help/PushNotificationSettings";

/** 毎回、本人の所属を確認してから表示する。 */
export const dynamic = "force-dynamic";

/**
 * ヘルプページのPropsの型。
 */
type Props = {
  params: Promise<{
    clubSlug: string;
  }>;
};

/**
 * ヘルプ・使い方のページ。閲覧だけでは、案内の表示設定を変えない。
 * @param props.params URLのclubSlug
 */
export default async function ClubHelpPage({ params }: Props) {
  const { clubSlug } = await params; // URLからclubSlugを読む
  const context = await requireClubAppAccess(clubSlug); // 本人の所属とアプリ利用可否を確認する関数
  const keys = await getAddToHomeScreenKeys(context.userId); // 【追加】利用者の印を作る関数
  // 【追加】VAPID公開鍵(公開してよい値)。未設定なら通知は設定できない扱いにする。秘密鍵はここでは扱わない。
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY?.trim() || null;
  const basePath =
    `/club/${encodeURIComponent(
      clubSlug,
    )}`;

   return (
    <section className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-900">
            ヘルプ・使い方
          </h1>
          <Link
            href={`${basePath}/account`}
            className="inline-flex rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            マイページへ戻る
          </Link>
        </div>
        {/* 【追加】ページ内の各説明へのリンク */}
        <nav aria-label="このページの内容" className="flex flex-wrap gap-2">
          <a
            href="#add-to-home-screen"
            className="inline-flex rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-100"
          >
            ホーム画面に追加する方法
          </a>
          <a
            href="#notification-settings"
            className="inline-flex rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-100"
          >
            通知の設定方法
          </a>
        </nav>
      </header>

      <section
        id="add-to-home-screen"
        aria-labelledby="add-to-home-screen-heading"
        className="scroll-mt-20 space-y-5 rounded-xl border border-slate-200 bg-white p-5"
      >
        <h2
          id="add-to-home-screen-heading"
          className="text-xl font-bold text-slate-900"
        >
          ホーム画面にクラブアプリを追加する
        </h2>
        <p className="text-sm leading-6 text-slate-700">
          スマホのホーム画面に、クラブアプリのアイコンを追加できます。追加すると、次回からそのアイコンを押してクラブアプリを開けます。
        </p>
        <p className="text-sm leading-6 text-slate-700">
          いま開いているクラブアプリの画面で、お使いのスマホに合わせて以下の操作をしてください。
        </p>

        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <h3 className="text-lg font-bold text-amber-900">
            追加するときの注意
          </h3>
          <p className="rounded-lg border border-amber-300 bg-amber-100 p-3 text-sm leading-6 text-amber-900">
            登録手続きやメールアドレスの確認に使った、メール内のリンクの画面からは追加しないでください。
          </p>
        </div>

<div className="space-y-2 rounded-lg border border-blue-300 bg-blue-50 p-4">
          <h3 className="text-lg font-bold text-blue-900">
            iPhoneの場合
          </h3>
          <ol className="list-decimal space-y-1 pl-6 text-sm leading-6 text-slate-800 marker:font-bold marker:text-blue-800">
            <li>
              アドレスが表示されている欄の下にある「共有」ボタンを押します。四角から上向きの矢印が出ているマークです。
            </li>
            <li>
              表示されたメニューを指で上になぞり、下にある項目を探します。
            </li>
            <li>「ホーム画面に追加」を押します。</li>
            <li>
              「Webアプリとして開く」または「ウェブアプリとして開く」が表示された場合は、スイッチをオンにします。
            </li>
            <li>「追加」を押します。</li>
          </ol>
          <p className="text-sm leading-6 text-slate-700">
            「ホーム画面に追加」が見つからない場合は、共有メニューの一番下にある「アクションを編集」から追加できます。
          </p>
        </div>

        <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
          <h3 className="text-lg font-bold text-emerald-900">
            Androidの場合
          </h3>
          <ol className="list-decimal space-y-1 pl-6 text-sm leading-6 text-slate-800 marker:font-bold marker:text-emerald-800">
            <li>
              アドレスが表示されている欄の右側にある「︙」（点が縦に3つ並んだボタン）を押します。
            </li>
            <li>
              「ホーム画面に追加」または「インストールしてショートカットを作成」を押します。
            </li>
            <li>
              「インストール」または「追加」が表示されたら押します。さらに確認画面が出た場合は、「追加」などのボタンを押して進めます。
            </li>
          </ol>
        </div>

        <p className="text-xs leading-5 text-slate-600">
          ※スマホの機種やバージョンによって、ボタンの名前や位置が異なる場合があります。
        </p>

        <div className="space-y-2">
          <h3 className="text-lg font-bold text-black">
            追加できたか確認する
          </h3>
          <p className="text-sm leading-6 text-black">
            スマホのホーム画面に戻り、「ARAO U-12」のアイコンを探してください。見つからないときは、ホーム画面を左右に切り替えて探してください。
          </p>
          <p className="text-sm leading-6 text-black">
            アイコンを押してクラブアプリが開けば完了です。
          </p>
          <p className="text-sm leading-6 text-black">
            ログイン画面が表示された場合は、登録したメールアドレスとパスワードでログインしてください。
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-bold text-black">
            「ホーム画面に追加」が見つからないとき
          </h3>
          <p className="text-sm leading-6 text-black">
            LINEやメールアプリの中で開いている場合などは、追加用の項目が表示されないことがあります。
          </p>
          <p className="text-sm leading-6 text-black">
            画面のメニューに「Safariで開く」「Chromeで開く」「ブラウザで開く」などがあれば押し、開き直してから操作してください。
          </p>
        </div>
      </section>

      {/* 【追加】通知の設定方法 */}
      <section
        id="notification-settings"
        aria-labelledby="notification-settings-heading"
        // 【修正】最後の項目でも、見出しがヘッダー直下に来るよう、画面の高さ分の最小高さを持たせる
        className="min-h-[calc(100dvh-5rem)] scroll-mt-20 space-y-5 rounded-xl border border-slate-200 bg-white p-5"
      >
        <h2
          id="notification-settings-heading"
          className="text-xl font-bold text-slate-900"
        >
          通知の設定方法
        </h2>
        <PushNotificationSettings
          vapidPublicKey={vapidPublicKey}
          userKey={keys?.userKey ?? null}
        />
      </section>
    </section>
  );
}