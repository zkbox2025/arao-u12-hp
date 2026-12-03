// app/(club-app)/club/[clubSlug]/_components/ClubFooter.tsx
// クラブアプリ共通フッター

"use client";

import Link from "next/link";

import {
  usePathname,
} from "next/navigation";

/**
 * 【追加】クラブ共通フッターのURLを作るために受け取るクラブslugの型。
 */
type ClubFooterProps = { // 【追加】共通フッターへ渡すクラブslugの型
  clubSlug: string; // 【追加】文字列型
};

/**
 * 【追加】共通フッターで強調するイベント・お知らせ・マイページの識別子型。
 */
type FooterItem = // 【追加】フッターのイベント・お知らせ・マイページの識別子型
  | "events" // 【追加】フッター項目として許可する文字列のリテラル型
  | "notice" // 【追加】フッター項目として許可する文字列のリテラル型
  | "account"; // 【追加】フッター項目として許可する文字列のリテラル型

  //正規化関数(URLの後ろの/を消す)
/**
 * 【追加】パスを受け取り、ルートを保ったまま末尾のスラッシュを除去する。
 */
function normalizePathname( // 【追加】ルート以外のパスから末尾のスラッシュを除く関数
  pathname: string, // 【追加】文字列型
): string { // 【追加】文字列型
  if (
    pathname.length > 1
  ) {
    return pathname.replace( // 【追加】パス末尾のスラッシュを除去するメソッド
      /\/+$/,
      "",
    );
  }

  return pathname;
}

//フッターを隠すページのURLを判定する関数（trueかfalseか）
/**
 * 【追加】現在のパスとクラブの基準パスから、新規・編集・LINE設定でフッターを隠すか判定する。
 */
function shouldHideFooter( // 【追加】新規・編集・LINE設定でフッターを隠すか判定する関数
  pathname: string, // 【追加】文字列型
  basePath: string, // 【追加】文字列型
): boolean { // 【追加】真偽値型
  const eventAdminPath =
    `${basePath}/admin/events`;

  const noticeAdminPath =
    `${basePath}/admin/notice`;

  /*
   * LINE通知設定は複数の編集フォームを含むため、
   * 新規・編集ページと同様に固定フッターを隠す。
   */
  const lineSettingsPath =
    `${basePath}/admin/settings/line`;

  const isEventNew =
    pathname ===
    `${eventAdminPath}/new`;

  const isEventEdit =
    pathname.startsWith( // 【追加】指定パスで始まるかを確認するメソッド
      `${eventAdminPath}/`,
    ) &&
    pathname.endsWith( // 【追加】指定した末尾で終わるかを確認するメソッド
      "/edit",
    );

  const isNoticeNew =
    pathname ===
    `${noticeAdminPath}/new`;

  const isNoticeEdit =
    pathname.startsWith( // 【追加】指定パスで始まるかを確認するメソッド
      `${noticeAdminPath}/`,
    ) &&
    pathname.endsWith( // 【追加】指定した末尾で終わるかを確認するメソッド
      "/edit",
    );

  const isLineSettings =
    pathname ===
    lineSettingsPath;

  return (
    isEventNew ||
    isEventEdit ||
    isNoticeNew ||
    isNoticeEdit ||
    isLineSettings
  );
}

//フッターの現在の選択を光らせるための判定
/**
 * 【追加】現在のパスとクラブの基準パスから、強調する項目を返す。対象外はnullを返す。
 */
function getActiveFooterItem( // 【追加】会員用・管理用パスから現在のフッター項目を返す関数
  pathname: string, // 【追加】文字列型
  basePath: string, // 【追加】文字列型
): FooterItem | null { // 【追加】フッターのイベント・お知らせ・マイページの識別子型 / 対象がないことを表すnull型
  const memberEventsPath =
    `${basePath}/events`;

  const adminEventsPath =
    `${basePath}/admin/events`;

  const memberNoticePath =
    `${basePath}/notice`;

  const adminNoticePath =
    `${basePath}/admin/notice`;

  const accountPath =
    `${basePath}/account`;

  if (
    pathname ===
      memberEventsPath ||
    pathname.startsWith( // 【追加】指定パスで始まるかを確認するメソッド
      `${memberEventsPath}/`,
    ) ||
    pathname ===
      adminEventsPath ||
    pathname.startsWith( // 【追加】指定パスで始まるかを確認するメソッド
      `${adminEventsPath}/`,
    )
  ) {
    return "events";
  }

  if (
    pathname ===
      memberNoticePath ||
    pathname.startsWith( // 【追加】指定パスで始まるかを確認するメソッド
      `${memberNoticePath}/`,
    ) ||
    pathname ===
      adminNoticePath ||
    pathname.startsWith( // 【追加】指定パスで始まるかを確認するメソッド
      `${adminNoticePath}/`,
    )
  ) {
    return "notice";
  }

  if (
    pathname ===
      accountPath ||
    pathname.startsWith( // 【追加】指定パスで始まるかを確認するメソッド
      `${accountPath}/`,
    )
  ) {
    return "account";
  }

  return null;
}

/**
 * フッター項目に対応するアイコンを表示する。
 * 読み上げにはリンク内の文字を使うため、アイコンは読み上げ対象外にする。
 */
function FooterIcon({
  item,
}: {
  item: FooterItem;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {item === "events" ? (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 11h18" />
          <path d="M8 15h2M14 15h2M8 18h2" />
        </>
      ) : item === "notice" ? (
        <>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </>
      ) : (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
        </>
      )}
    </svg>
  );
}

/**
 * 【追加】クラブslugと現在のパスを使い、表示対象のページで会員用または管理用の共通フッターを返す。
 */
export function ClubFooter({ // 【追加】現在のクラブとパスに対応する共通ナビゲーションを表示するComponent
  clubSlug,
}: ClubFooterProps) { // 【追加】共通フッターへ渡すクラブslugの型
  const rawPathname =//現在のページのURLをそのまま抜き出す
    usePathname(); // 【追加】現在のパス名を取得するhook

  const pathname =
    normalizePathname(//正規化する（後ろの/を消す） / 【追加】ルート以外のパスから末尾のスラッシュを除く関数
      rawPathname,
    );

  const basePath =
    `/club/${encodeURIComponent( // 【追加】パスへ埋め込む値をURL用にエンコードする関数
      clubSlug,
    )}`;

  if (
    shouldHideFooter(//フッターを隠すページのURLかを判定しtrueならnullを返す / 【追加】新規・編集・LINE設定でフッターを隠すか判定する関数
      pathname,
      basePath,
    )
  ) {
    return null;
  }

  const activeItem =
    getActiveFooterItem(//フッターの現在の選択を光らせるための判定 / 【追加】会員用・管理用パスから現在のフッター項目を返す関数
      pathname,
      basePath,
    );


      /*
   * 現在表示しているページが
   * 管理画面配下かどうかを判定する。
   */
  const isAdminPage =
    pathname ===
      `${basePath}/admin` ||
    pathname.startsWith(//URLが、/admin/ という文字から始まっているか / 【追加】指定パスで始まるかを確認するメソッド
      `${basePath}/admin/`,
    );

  const items:
    readonly { // 【追加】要素を変更しない読取専用の配列型
      id: FooterItem; // 【追加】フッターのイベント・お知らせ・マイページの識別子型
      label: string; // 【追加】文字列型
      href: string; // 【追加】文字列型
    }[] = [
      {
        id: "events",
        label: "イベント",
        href: isAdminPage
          ? `${basePath}/admin/events`
          : `${basePath}/events`,
      },
      {
        id: "notice",
        label: "お知らせ",
        href: isAdminPage
          ? `${basePath}/admin/notice`
          : `${basePath}/notice`,
      },
      {
        id: "account",
        label: "マイページ",
        href:
          `${basePath}/account`,
      },
    ];

   return (
        <footer
      className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 px-3 backdrop-blur"
      style={{
        paddingTop: "12px",
        paddingBottom:
          "calc(20px + max(24px, env(safe-area-inset-bottom, 0px)))",
      }}
    >
      <nav
        aria-label="クラブアプリ"
        className="mx-auto grid w-full max-w-3xl grid-cols-3 gap-2"
      >
        {items.map((item) => {
          const selected =
            item.id === activeItem;

          return (
            <Link
              prefetch={false}
              key={item.id}
              href={item.href}
              aria-current={
                selected ? "page" : undefined
              }
              style={{
                height: "56px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "2px",
              }}
              className={
                selected
                  ? "rounded-lg text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  : "rounded-lg text-neutral-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              }
            >
              <span
                style={{
                  width: "52px",
                  height: "28px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
                className={
                  selected
                    ? "rounded-full bg-blue-100"
                    : "rounded-full"
                }
              >
                <FooterIcon item={item.id} />
              </span>

              <span
                className={
                  selected
                    ? "whitespace-nowrap text-xs font-bold leading-4"
                    : "whitespace-nowrap text-xs font-medium leading-4"
                }
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </footer>
  );
}