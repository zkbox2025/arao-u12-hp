// app/(club-app)/club/[clubSlug]/_components/AddToHomeScreenNotice.tsx
// ログイン後に1回だけ表示する「ホーム画面から、すぐに開けます」の案内（画面を塞がない帯）

"use client";

import Link from "next/link";
import {
  useEffect,
  useState,
} from "react";

import {
  buildAddToHomeScreenStorageKey,//案内の保存キーを作る関数
  readAddToHomeScreenStatus,//保存してあるstatusを読む関数
  readLastShownLoginKey,//最後に表示したログインの印を読む関数
  shouldShowAddToHomeScreen,//案内を表示するかを判定する関数
  writeAddToHomeScreenStatus,//statusを保存する関数
  writeLastShownLoginKey,//今回のログインで表示した印を保存する関数
  type AddToHomeScreenStatus,//案内の状態の型
  type AddToHomeScreenStorage,//保存先の型
} from "@/domain/club/account/add-to-home-screen";

/**
 * 案内のPropsの型。
 */
type Props = {
  userKey: string; // 利用者ごとの印（ハッシュ）
  loginKey: string; // ログインごとの印（ハッシュ）
  helpHref: string; // ヘルプ内の手順へのパス（アンカー付き）
};

/**
 * localStorageを安全に取得する。使えない場合はnull。
 * @returns 保存先、またはnull
 */
function getBrowserStorage(): AddToHomeScreenStorage | null {
  try {
    return window.localStorage; // ブラウザー保存領域
  } catch {
    return null;
  }
}

/**
 * ホーム画面への追加を案内する帯のComponent。
 * 表示の可否はブラウザー保存から判定し、保存できない場合は表示しない。
 * @param props.userKey 利用者ごとの印
 * @param props.loginKey ログインごとの印
 * @param props.helpHref ヘルプの手順への移動先
 */
export function AddToHomeScreenNotice({
  userKey,
  loginKey,
  helpHref,
}: Props) {
  const [visible, setVisible] = useState(false); // 表示状態を持つhook

  useEffect(() => { // 画面表示後に保存を確認するhook
    const storage = getBrowserStorage(); // 保存先を取得する関数
    if (!storage) {
      return;
    }
    const status = readAddToHomeScreenStatus(storage, userKey); // statusを読む関数
    const lastShown = readLastShownLoginKey(storage, userKey); // 表示済みの印を読む関数
    if (!shouldShowAddToHomeScreen(status, lastShown, loginKey)) { // 表示判定の関数
      return;
    }
    // 表示した印を先に保存し、保存できないときは繰り返し表示しないよう出さない。
    if (writeLastShownLoginKey(storage, userKey, loginKey)) { // 印を保存する関数
      // 保存(外部システム)の確認結果を、effect本体ではなくコールバックで反映する。
      queueMicrotask(() => setVisible(true)); // 非同期実行の標準関数 / 表示状態を更新する関数
    }
  }, [userKey, loginKey]);

  useEffect(() => { // 別タブでの操作を反映するhook
    const statusKey = buildAddToHomeScreenStorageKey(userKey, "status"); // 状態のキーを作る関数
    /**
     * 別タブでstatusが変わったら、この帯を閉じる。
     * @param event storageイベント
     */
    function handleStorage(event: StorageEvent) { // storageイベントの処理関数
      if (event.key === statusKey) {
        setVisible(false); // 表示状態を更新する関数
      }
    }
    window.addEventListener("storage", handleStorage); // イベント登録メソッド
    return () => {
      window.removeEventListener("storage", handleStorage); // イベント解除メソッド
    };
  }, [userKey]);

  /**
   * statusを保存して帯を閉じる。保存できなくてもアプリの利用は妨げない。
   * @param status 保存する状態
   */
  function choose(status: AddToHomeScreenStatus) {
    const storage = getBrowserStorage(); // 保存先を取得する関数
    if (storage) {
      writeAddToHomeScreenStatus(storage, userKey, status); // statusを保存する関数
    }
    setVisible(false); // 表示状態を更新する関数
  }

  if (!visible) {
    return null;
  }

  return (
    <section
      aria-labelledby="add-to-home-screen-title"
      className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4"
    >
      <h2
        id="add-to-home-screen-title"
        className="text-base font-bold text-slate-900"
      >
        ホーム画面から、すぐに開けます
      </h2>
      <p className="mt-1 text-sm leading-6 text-slate-700">
        スマホのホーム画面にアイコンを追加すると、次回からアイコンを押すだけでクラブアプリを開けます。
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Link
          href={helpHref}
          onClick={() => choose("DEFERRED")} // DEFERREDで保存して閉じるコールバック
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
        >
          追加する方法を見る
        </Link>
        <button
          type="button"
          onClick={() => choose("DISMISSED")} // DISMISSEDで保存して閉じるコールバック
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          追加済み・今後表示しない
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
        「あとで」を選ぶと、次回のログイン時にもう一度ご案内します。追加方法は、マイページの「ヘルプ・使い方」からいつでも確認できます。
      </p>
    </section>
  );
}
