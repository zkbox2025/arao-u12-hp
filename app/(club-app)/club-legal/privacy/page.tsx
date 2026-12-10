// app/(club-app)/club-legal/privacy/page.tsx
// クラブ運営アプリのプライバシーポリシー(ログインなしで開ける)。

import type { Metadata } from "next"; // ページのmetadataの型

import {
  CLUB_LEGAL_CONTACT_EMAIL, // 運営者の連絡先
  CLUB_LEGAL_OPERATOR_NAME, // 運営者の表記
} from "@/domain/club/legal/legal-paths";

import { LegalPageShell } from "../_components/LegalPageShell"; // 共通の枠
import { LegalSection } from "../_components/LegalSection"; // 見出し付きの1節

/** タブの題名。 */
export const metadata: Metadata = {
  title: "プライバシーポリシー | クラブ運営アプリ",
};

/**
 * プライバシーポリシーのページ。
 * @returns プライバシーポリシーの本文。
 */
export default function ClubPrivacyPage() {
  return (
    <LegalPageShell title="クラブ運営アプリ プライバシーポリシー">
      <p>
        {CLUB_LEGAL_OPERATOR_NAME}(以下「運営者」)は、クラブ運営アプリ(以下「本アプリ」)に
        おける利用者の情報を、次のとおり取り扱います。
      </p>

      <LegalSection title="1. 取得する情報">
        <ul className="list-disc space-y-1 pl-5">
          <li>保護者のメールアドレス、氏名</li>
          <li>
            パスワード(認証サービスが管理します。運営者は、読み取れる形では保存しません)
          </li>
          <li>子どもの氏名、学年</li>
          <li>クラブへの所属、役割、参加の承認の状況</li>
          <li>お知らせやイベントの既読の状況</li>
          <li>通知の受信登録の情報(端末の識別に使う情報)</li>
          <li>お問い合わせの内容、問い合わせ時の画面のURL、ブラウザの種類などの情報</li>
          <li>ログインの状態を保つための情報(Cookie)</li>
          <li>案内の表示状態など、端末に保存する設定(ブラウザのローカルストレージ)</li>
        </ul>
      </LegalSection>

      <LegalSection title="2. 利用目的">
        <ol className="list-decimal space-y-1 pl-5">
          <li>本アプリの提供、本人の確認、ログインの管理</li>
          <li>クラブからのお知らせ、イベントの案内の表示と通知</li>
          <li>クラブの運営に必要な、会員の管理</li>
          <li>問い合わせへの対応、不具合の調査</li>
          <li>本アプリの安全な運営、改善</li>
          <li>規約の変更などの、重要なお知らせ</li>
        </ol>
      </LegalSection>

      <LegalSection title="3. クラブと運営者の役割">
        <p>
          会員の情報は、クラブの運営のために、クラブの代表者や管理者が閲覧します。運営者は、
          本アプリの提供と、不具合の対応に必要な範囲でのみ、情報を取り扱います。
        </p>
      </LegalSection>

      <LegalSection title="4. 第三者への提供と委託">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            法令に基づく場合を除き、本人の同意なく、第三者へ個人情報を提供しません。
          </li>
          <li>
            本アプリの提供のため、次のサービスに、取り扱いを委託しています。
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>Supabase(データベース、認証、ファイルの保管)</li>
              <li>Vercel(アプリの配信)</li>
              <li>Resend(メールの送信)</li>
              <li>LINE(クラブが設定したLINEグループへの通知)</li>
              <li>スマホの通知サービス(Apple、Googleなど)</li>
            </ul>
          </li>
          <li>これらのサービスの事業者は、日本国外にサーバーを持つ場合があります。</li>
        </ol>
      </LegalSection>

      <LegalSection title="5. 保存期間">
        <p>
          情報は、本アプリの提供に必要な間、保存します。退会しても、クラブの運営の記録のため、
          情報は保存されます。削除を希望する場合は、運営者へ連絡してください。確認のうえ、
          削除します。
        </p>
      </LegalSection>

      <LegalSection title="6. 開示・訂正・削除">
        <p>
          自分の情報の、開示、訂正、削除を希望する場合は、運営者へ連絡してください。氏名や
          子どもの情報は、マイページからも、変更できます。本人であることを確認したうえで、
          対応します。
        </p>
      </LegalSection>

      <LegalSection title="7. 安全管理">
        <p>
          情報への不正なアクセス、漏えいなどを防ぐために、通信の暗号化、アクセスの制限などの、
          適切な対策をとります。
        </p>
      </LegalSection>

      <LegalSection title="8. お子さまの情報">
        <p>
          子どもの情報は、保護者が登録します。子どもの氏名と学年は、クラブの運営に必要な範囲でのみ、
          利用します。
        </p>
      </LegalSection>

      <LegalSection title="9. Cookieなどについて">
        <p>
          ログインの状態の維持、参加の申請の手続き、通知の設定のために、Cookieを使います。
          広告や、利用状況の分析のためには、使っていません。ブラウザの設定でCookieを無効に
          すると、本アプリが利用できなくなります。
        </p>
      </LegalSection>

      <LegalSection title="10. 変更">
        <p>
          本ポリシーを変更する場合は、本アプリに掲載します。重要な変更は、お知らせします。
        </p>
      </LegalSection>

      <LegalSection title="11. お問い合わせ">
        <p>運営者: {CLUB_LEGAL_OPERATOR_NAME}</p>
        <p>連絡先: {CLUB_LEGAL_CONTACT_EMAIL}</p>
      </LegalSection>
    </LegalPageShell>
  );
}
