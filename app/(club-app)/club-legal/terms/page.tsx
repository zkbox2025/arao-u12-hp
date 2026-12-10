// app/(club-app)/club-legal/terms/page.tsx
// クラブ運営アプリの利用規約(ログインなしで開ける)。

import type { Metadata } from "next"; // ページのmetadataの型

import {
  CLUB_LEGAL_CONTACT_EMAIL, // 運営者の連絡先
  CLUB_LEGAL_OPERATOR_NAME, // 運営者の表記
} from "@/domain/club/legal/legal-paths";

import { LegalPageShell } from "../_components/LegalPageShell"; // 共通の枠
import { LegalSection } from "../_components/LegalSection"; // 見出し付きの1節

/** タブの題名。 */
export const metadata: Metadata = {
  title: "利用規約 | クラブ運営アプリ",
};

/**
 * 利用規約のページ。
 * @returns 利用規約の本文。
 */
export default function ClubTermsPage() {
  return (
    <LegalPageShell title="クラブ運営アプリ 利用規約">
      <p>
        この利用規約(以下「本規約」)は、{CLUB_LEGAL_OPERATOR_NAME}(以下「運営者」)が提供する
        クラブ運営アプリ(以下「本アプリ」)の利用条件を定めるものです。本アプリを利用する人
        (以下「利用者」)は、本規約に同意したうえで利用してください。
      </p>

      <LegalSection title="第1条(本アプリの内容)">
        <p>
          本アプリは、スポーツクラブなどが、会員へのお知らせ、イベントの案内、連絡を行うための
          仕組みです。
        </p>
      </LegalSection>

      <LegalSection title="第2条(クラブと運営者の関係)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            本アプリを利用するクラブ(以下「クラブ」)は、自らの会員の情報について、利用目的と
            取り扱いを決めます。
          </li>
          <li>
            運営者は、クラブの利用のために、本アプリを提供し、情報を保管します。クラブの会員募集、
            承認、活動内容、お知らせの内容については、クラブが責任を負います。
          </li>
        </ol>
      </LegalSection>

      <LegalSection title="第3条(登録)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>利用者は、正確な情報を登録してください。</li>
          <li>
            利用者は、クラブが発行した参加リンクから申請し、クラブの承認を受けて利用を開始します。
          </li>
          <li>未成年の子どもの情報は、保護者が登録してください。</li>
        </ol>
      </LegalSection>

      <LegalSection title="第4条(アカウントの管理)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>利用者は、自分のメールアドレスとパスワードを、自分の責任で管理してください。</li>
          <li>
            パスワードは、他人に教えないでください。運営者やクラブの代表が、パスワードをお尋ねする
            ことはありません。
          </li>
          <li>
            第三者による使用で生じた損害について、運営者は、運営者に故意または重大な過失がある
            場合を除き、責任を負いません。
          </li>
        </ol>
      </LegalSection>

      <LegalSection title="第5条(禁止事項)">
        <p>利用者は、次の行為をしてはいけません。</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>法令や公序良俗に反する行為</li>
          <li>他の利用者、クラブ、第三者を、傷つけたり、不利益を与えたりする行為</li>
          <li>他人になりすます行為</li>
          <li>本アプリの運営を妨げる行為(不正アクセス、過度な負荷をかける行為を含む)</li>
          <li>本アプリの内容を、無断で、本アプリの外へ公開する行為</li>
          <li>その他、運営者が不適切と判断する行為</li>
        </ol>
      </LegalSection>

      <LegalSection title="第6条(利用料金)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>本アプリは、現在、無料で利用できます。</li>
          <li>
            今後、有料のプランを設ける場合は、事前に、利用者またはクラブへお知らせします。
            お知らせなく、有料にすることはありません。
          </li>
        </ol>
      </LegalSection>

      <LegalSection title="第7条(サービスの変更・中断・終了)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            運営者は、保守、障害、その他の事情により、事前の通知なく、本アプリの全部または
            一部を、変更、中断、終了することがあります。
          </li>
          <li>終了する場合は、できる限り事前にお知らせします。</li>
        </ol>
      </LegalSection>

      <LegalSection title="第8条(利用の停止)">
        <p>
          利用者が本規約に違反した場合、運営者またはクラブは、利用者の利用を停止し、または登録を
          取り消すことがあります。
        </p>
      </LegalSection>

      <LegalSection title="第9条(通知について)">
        <p>
          通知は、スマホの仕組みを使って送られます。端末や通信の状況によって、通知が届かない、
          または遅れることがあります。重要な連絡は、通知だけに頼らず、本アプリの画面でも確認
          してください。
        </p>
      </LegalSection>

      <LegalSection title="第10条(免責)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            運営者は、本アプリが、障害、誤りなく、常に利用できることを保証しません。
          </li>
          <li>
            運営者は、運営者に故意または重大な過失がある場合を除き、本アプリの利用または利用
            できなかったことで生じた損害について、責任を負いません。
          </li>
          <li>利用者とクラブ、または利用者同士のトラブルは、当事者の間で解決してください。</li>
        </ol>
      </LegalSection>

      <LegalSection title="第11条(規約の変更)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>運営者は、必要に応じて、本規約を変更することがあります。</li>
          <li>
            変更後の規約は、本アプリに掲載したときから効力を生じます。重要な変更は、本アプリまたは
            クラブを通じて、お知らせします。
          </li>
        </ol>
      </LegalSection>

      <LegalSection title="第12条(準拠法・管轄)">
        <p>
          本規約は、日本法に基づいて解釈されます。本アプリに関して紛争が生じた場合は、運営者の
          所在地を管轄する裁判所を、第一審の専属的合意管轄とします。
        </p>
      </LegalSection>

      <LegalSection title="第13条(お問い合わせ)">
        <p>運営者: {CLUB_LEGAL_OPERATOR_NAME}</p>
        <p>連絡先: {CLUB_LEGAL_CONTACT_EMAIL}</p>
      </LegalSection>
    </LegalPageShell>
  );
}
