// app/(club-app)/club/[clubSlug]/_components/PushNotificationNotice.tsx
// 「クラブからの更新通知を受け取る」案内の帯(画面を塞がない。許可の確認は、この帯では出さない)

"use client";

import Link from "next/link";
import {
  useEffect,
  useState,
} from "react";

import {
  readPushNoticeStatus,//保存してある案内の状態を読む関数
  writePushNoticeLastShownLoginKey,//今回のログインで表示した印を保存する関数
  writePushNoticeStatus,//案内の状態を保存する関数
  type PushNoticeStatus,//案内の状態の型
} from "@/domain/club/push/push-notice";

/**
 * 案内の帯のPropsの型。
 */
type Props = {
  userKey: string; // 利用者ごとの印(ハッシュ)
  loginKey: string; // ログインごとの印(ハッシュ)
  helpHref: string; // ヘルプの通知設定へのパス(アンカー付き)
};

/**
 * localStorageを安全に取得する。使えない場合はnull。
 * @returns 保存先、またはnull
 */
function getBrowserStorage(): Storage | null {
  try {
    return window.localStorage; // ブラウザー保存領域
  } catch {
    return null;
  }
}

/**
 * 通知の案内の帯のComponent。表示してよいと判断された場合だけ描画される。
 * 表示した印を先に保存し、保存できないときは繰り返し表示しないよう出さない。
 * @param props.userKey 利用者ごとの印
 * @param props.loginKey ログインごとの印
 * @param props.helpHref ヘルプの通知設定への移動先
 */
export function PushNotificationNotice({
  userKey,
  loginKey,
  helpHref,
}: Props) {
  const [visible, setVisible] = useState(false); // 表示状態を持つhook

  useEffect(() => { // 表示した印を保存してから表示するhook
    const storage = getBrowserStorage(); // 保存先を取得する関数
    if (!storage) {
      return;
    }
    if (writePushNoticeLastShownLoginKey(storage, userKey, loginKey)) { // 印を保存する関数（印とはこのログイン中にすでに帯を表示したかどうかの判定のこと）
      queueMicrotask(() => setVisible(true)); // 非同期実行の標準関数 / 表示状態を更新する関数
    }
  }, [userKey, loginKey]);

  /**
   * statusを保存して帯を閉じる。保存できなくても、アプリの利用は妨げない。
   * @param status 保存する状態
   */
  function choose(status: PushNoticeStatus) {
    const storage = getBrowserStorage(); // 保存先を取得する関数
    if (storage && status !== readPushNoticeStatus(storage, userKey)) { // 状態を読む関数
      writePushNoticeStatus(storage, userKey, status); // 状態を保存する関数
    }
    setVisible(false); // 表示状態を更新する関数
  }

  if (!visible) {
    return null;
  }

  return (
    <section
      aria-labelledby="push-notice-title"
      className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"
    >
      <h2
        id="push-notice-title"
        className="text-base font-bold text-slate-900"
      >
        クラブからの更新通知を受け取る
      </h2>
      <p className="mt-1 text-sm leading-6 text-slate-700">
        お知らせやイベントの更新を、スマホへの通知で受け取れます。
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Link
          href={helpHref}
          onClick={() => choose("DEFERRED")} // DEFERREDで保存して閉じるコールバック
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
        >
          通知設定をする方法を見る
        </Link>
        <button
          type="button"
          onClick={() => choose("DISMISSED")} // DISMISSEDで保存して閉じるコールバック
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          通知設定済み・今後表示しない
        </button>
        <button
          type="button"
          onClick={() => choose("DEFERRED")} // DEFERREDで保存して閉じるコールバック
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          あとで
        </button>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-600">
        ※通知設定方法は、マイページの『ヘルプ・使い方』からいつでも確認できます。
      </p>
    </section>
  );
}
