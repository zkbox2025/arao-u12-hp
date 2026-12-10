// app/(club-app)/club/[clubSlug]/help/PushNotificationSettings.tsx
// ヘルプの「通知の設定方法」。通知の許可・受信登録・停止を、ボタンの操作だけで行う

"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  AccountConfirmDialog,//【追加】確認ダイアログ(モーダル)のComponent
} from "@/app/(club-app)/club/[clubSlug]/account/AccountConfirmDialog";
import {
  checkPushSubscriptionAction,//この端末の登録がサーバーに保存済みかを確認するServer Action
  registerPushSubscriptionAction,//受信登録をサーバーへ保存するServer Action
  removePushSubscriptionAction,//この端末の受信登録を削除するServer Action
} from "@/app/(club-app)/club/push-actions";
import {
  writePushDeviceSetting,//この端末・利用者の通知の意思を保存する関数
} from "@/domain/club/push/push-device-setting";
import {
  decidePushAvailability,//環境から案内する状態を決める関数
  detectPushPlatform,//端末の種類を判定する関数
  type PushAvailability,//案内する状態の型
  type PushEnvironment,//通知に関する環境の型
} from "@/domain/club/push/push-environment";
import {
  vapidPublicKeyToBytes,//VAPID公開鍵をsubscribe用のバイト列へ変換する関数
} from "@/domain/club/push/push-subscription";

/**
 * 通知設定のPropsの型。
 */
type Props = {
  vapidPublicKey: string | null; // サーバーに設定されたVAPID公開鍵(未設定ならnull)
  userKey: string | null; // 利用者ごとの印(ハッシュ)。取得できない場合はnull
};

/**
 * この端末・利用者の通知の意思を保存する。保存できなくても設定自体は妨げない。
 * @param userKey 利用者ごとの印
 * @param setting 保存する意思
 */
function saveSetting(userKey: string | null, setting: "ENABLED" | "STOPPED"): void {
  if (!userKey) {
    return;
  }
  try {
    writePushDeviceSetting(window.localStorage, userKey, setting); // 意思の保存関数
  } catch {
    // 保存領域が使えない場合は何もしない。
  }
}

/** Service Workerの配置パスと有効範囲。クラブアプリの画面だけを対象にする。 */
const SERVICE_WORKER_PATH = "/club/sw.js";
const SERVICE_WORKER_SCOPE = "/club/";

/** 画面の表示状態。 */
type ViewState =
  | { kind: "CHECKING" }//確認中
  | { kind: "READY"; availability: PushAvailability; registered: boolean }//表示準備完了
  | { kind: "WORKING" }//処理中(登録・解除の実行中)
  | { kind: "FAILED"; availability: PushAvailability; registered: boolean };//失敗

/** 画面を開いた時点の環境と状態。 */
type Snapshot = {
  platform: PushEnvironment["platform"]; // 端末の種類
  availability: PushAvailability; // 案内する状態
  registered: boolean; // この端末の受信登録がサーバーに保存済みか
};

/**
 * ブラウザーの現在の環境を読み取って判定しやすい値で返す。画面表示後(ブラウザー内)でだけ呼ぶ。
 * @param hasPublicKey VAPID公開鍵が設定されているか
 * @returns 通知に関する環境
 */
function readEnvironment(hasPublicKey: boolean): PushEnvironment {
  const standaloneByMedia = window.matchMedia("(display-mode: standalone)").matches; // 表示モードの判定
  const standaloneByNavigator =
    (navigator as Navigator & { standalone?: boolean }).standalone === true; // 型アサーション: iOS独自のstandalone
  const hasNotification = "Notification" in window;
  return {
    platform: detectPushPlatform(
      navigator.userAgent,
      navigator.platform,
      navigator.maxTouchPoints,
    ), // 端末の種類を判定する関数
    isStandalone: standaloneByMedia || standaloneByNavigator,
    isSecureContext: window.isSecureContext,
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification,
    permission: hasNotification ? Notification.permission : null,
    hasPublicKey,
  };
}

/**
 * この端末の既存の受信登録を取得する(新規に許可は求めない)。
 * @returns 受信登録、なければnull
 */
async function getExistingSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_SCOPE); // SERVICE_WORKER_SCOPE の範囲に登録済みの Service Worker（ServiceWorkerRegistration：バックグラウンドで動く仕組み）を取得する
  if (!registration) {
    return null;
  }
  return registration.pushManager.getSubscription(); // 受信登録の取得メソッド
}

/**
 * 画面を開いた時点の状態を調べる。許可の確認画面は出さない。
 * 許可済みでも、受信登録とサーバー保存の両方がそろうまで「完了」にしない。
 * @param hasPublicKey VAPID公開鍵が設定されているか
 * @returns 環境と状態
 */
async function takeSnapshot(hasPublicKey: boolean): Promise<Snapshot> {
  const environment = readEnvironment(hasPublicKey); // 環境を読む関数
  const availability = decidePushAvailability(environment); // 案内状態を決める関数
  let registered = false;
  if (availability === "AVAILABLE" && environment.permission === "granted") {
    try {
      const subscription = await getExistingSubscription(); // 既存の受信登録を取る関数
      if (subscription) {
        const result = await checkPushSubscriptionAction(subscription.endpoint); // サーバー保存の確認
        registered = result.ok && result.registered;
      }
    } catch {
      registered = false;
    }
  }
  return { platform: environment.platform, availability, registered };
}

/**
 * 通知の設定方法と、設定ボタンのComponent。
 * @param props.vapidPublicKey VAPID公開鍵
 * @param props.userKey 【追加】利用者ごとの印
 */
export function PushNotificationSettings({ vapidPublicKey, userKey }: Props) {
  const [platform, setPlatform] = useState<Snapshot["platform"] | null>(null); // 端末の種類
  const [view, setView] = useState<ViewState>({ kind: "CHECKING" }); // 表示状態
  const [confirmKind, setConfirmKind] = useState<"enable" | "disable" | null>(null); // 【追加】開いている確認ダイアログ(なければnull)

  /** 状態を調べ直して、画面へ反映する。 */
  const refresh = useCallback(async () => { // 再確認のコールバック
    const snapshot = await takeSnapshot(vapidPublicKey !== null); // 状態を調べる関数
    if (snapshot.registered) {
      saveSetting(userKey, "ENABLED"); // 登録済みなら、再ログイン時の自動復元の対象にする（ログアウト時にデータを削除するため、ログイン時に再度復元する必要があるため）
    }
    setPlatform(snapshot.platform);
    setView({
      kind: "READY",
      availability: snapshot.availability,
      registered: snapshot.registered,
    });
  }, [vapidPublicKey, userKey]);

  useEffect(() => { // 画面表示後に状態を調べるhook
    // 外部(ブラウザー)の状態の確認結果は、非同期の完了後に反映する。
    queueMicrotask(() => { // 非同期実行の標準関数
      void refresh(); // 再確認の関数
    });
    /** 設定アプリから戻ったときに、状態を再確認する。 */
    function handleVisibility() { // 表示状態の変化の処理関数
      if (document.visibilityState === "visible") {
        void refresh(); // 再確認の関数
      }
    }
    document.addEventListener("visibilitychange", handleVisibility); // イベント登録メソッド
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility); // イベント解除メソッド
    };
  }, [refresh]);

  /** 「通知を有効にする」: 許可の確認 → 受信登録 → サーバー保存の全てが成功した場合だけ完了にする。 */
  async function enable() { // 有効化の処理関数
    if (view.kind === "WORKING" || vapidPublicKey === null) {
      return; // 二重実行を防ぐ
    }
    setView({ kind: "WORKING" });
    try {
      // 許可の確認画面は、ボタン操作の直後にだけ出す。許可済みなら出さない。
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission(); // 許可を求める標準メソッド
      if (permission !== "granted") {
        await refresh(); // 状態の再確認(拒否ならDENIED案内)
        return;
      }
      await navigator.serviceWorker.register(SERVICE_WORKER_PATH, { // SW登録メソッド
        scope: SERVICE_WORKER_SCOPE,
      });
      const registration = await navigator.serviceWorker.ready; // SWが有効になるまで待つ
      let subscription = await registration.pushManager.getSubscription(); // 既存の受信登録
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({ // 受信登録メソッド
          userVisibleOnly: true,
          applicationServerKey: vapidPublicKeyToBytes(vapidPublicKey), // 鍵のバイト列変換関数
        });
      }
      const result = await registerPushSubscriptionAction(subscription.toJSON()); // サーバー保存
      if (!result.ok) {
        // 受信登録は残したまま失敗にする。もう一度押すと、同じ登録を保存し直す(重複しない)。
        setView({ kind: "FAILED", availability: "AVAILABLE", registered: false });
        return;
      }
      saveSetting(userKey, "ENABLED"); // 【追加】再ログイン時の自動復元の対象にする
      setView({ kind: "READY", availability: "AVAILABLE", registered: true });
    } catch {
      setView({ kind: "FAILED", availability: "AVAILABLE", registered: false });
    }
  }

  /** 「この端末の通知を停止する」: サーバーの登録を削除してから、端末の受信登録を解除する。 */
  async function disable() { // 停止の処理関数
    if (view.kind === "WORKING") {
      return;
    }
    setView({ kind: "WORKING" });
    try {
      const subscription = await getExistingSubscription(); // 既存の受信登録を取る関数
      if (subscription) {
        const result = await removePushSubscriptionAction(subscription.endpoint); // サーバー削除
        if (!result.ok) {
          setView({ kind: "FAILED", availability: "AVAILABLE", registered: true });
          return;
        }
        await subscription.unsubscribe(); // 端末の受信登録を解除するメソッド
      }
      saveSetting(userKey, "STOPPED"); // 明示的に停止した端末は、自動で再開しない
      setView({ kind: "READY", availability: "AVAILABLE", registered: false });
    } catch {
      setView({ kind: "FAILED", availability: "AVAILABLE", registered: true });
    }
  }

  const availability: PushAvailability | null =
    view.kind === "READY" || view.kind === "FAILED" ? view.availability : null;
  const registered =
    (view.kind === "READY" || view.kind === "FAILED") && view.registered;

  return (
    <div className="space-y-5">
      <p className="text-sm leading-6 text-slate-700">
        新しいお知らせやイベントの更新を、スマホへの通知で受け取れます。
      </p>

      {view.kind === "CHECKING" ? (
        <p className="text-sm text-slate-600" role="status">
          お使いの端末を確認しています…
        </p>
      ) : null}

      {availability === "NEEDS_HOME_SCREEN" ? (
        <div className="rounded-lg border border-amber-300 bg-amber-100 p-4 text-sm leading-6 text-amber-900">
          iPhoneでは、ホーム画面に追加したクラブアプリのアイコンから開いたときだけ、通知を設定できます。
          上の「ホーム画面にクラブアプリを追加する」の手順で追加し、ホーム画面のアイコンから、このページをもう一度開いてください。
        </div>
      ) : null}

      {availability === "UNSUPPORTED" ? (
        <div className="rounded-lg border border-slate-300 bg-slate-100 p-4 text-sm leading-6 text-slate-800" role="status">
          この環境では通知を設定できません。ブラウザーや端末が通知に対応していない、または、通知に必要な安全な接続（https）で開かれていない可能性があります。お使いのスマホの標準ブラウザーで、クラブアプリを開き直してください。
        </div>
      ) : null}

      {availability === "DENIED" ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-900" role="status">
          このスマホでは、クラブアプリの通知が許可されていません。下の「以前『許可しない』を選んだ方・通知をオフにした方」の手順で、端末の設定から通知をオンにしてください。
        </div>
      ) : null}

      {availability === "AVAILABLE" && !registered ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setConfirmKind("enable")} // 【修正】確認ダイアログを開くコールバック
            className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
          >
            通知を有効にする
          </button>
          <p className="text-xs leading-5 text-slate-600">
            ※すでに通知を許可している場合は、許可を求める画面が表示されず、受信登録を行います。
          </p>
        </div>
      ) : null}

      {view.kind === "WORKING" ? (
        <button
          type="button"
          disabled
          className="min-h-11 rounded-lg bg-slate-400 px-4 py-2 text-sm font-bold text-white"
        >
          設定しています…
        </button>
      ) : null}

      {view.kind === "FAILED" ? (
        <p className="text-sm font-bold text-red-700" role="alert">
          設定を完了できませんでした。もう一度お試しください。
        </p>
      ) : null}

      {availability === "AVAILABLE" && registered ? (
        <div className="space-y-3">
          <p
            className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-bold text-emerald-900"
            role="status"
          >
            通知設定が完了しました
          </p>
          <button
            type="button"
            onClick={() => setConfirmKind("disable")} // 【修正】確認ダイアログを開くコールバック
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            この端末の通知を停止する
          </button>
          <p className="text-xs leading-5 text-slate-600">
            ※停止すると、この端末にだけ通知が届かなくなります。案内の「今後表示しない」とは別の設定です。
          </p>
        </div>
      ) : null}

      {/* 【追加】有効化・停止の確認。「確認する」を押したクリックの中で処理を始める(許可の画面は、この操作の直後にだけ出せるため) */}
      <AccountConfirmDialog
        isOpen={confirmKind !== null}
        pending={false}
        title={confirmKind === "disable" ? "この端末の通知を停止しますか？" : "この端末の通知を有効にしますか？"}
        confirmLabel={confirmKind === "disable" ? "停止する" : "有効にする"}
        onClose={() => setConfirmKind(null)} // ダイアログを閉じるコールバック
        onConfirm={() => {
          const kind = confirmKind; // 押された時点の種類を控える
          setConfirmKind(null); // ダイアログを閉じる
          if (kind === "disable") {
            void disable(); // 停止を実行する関数
          } else if (kind === "enable") {
            void enable(); // 有効化を実行する関数
          }
        }}
      >
        {confirmKind === "disable"
          ? "「停止する」を押すと、この端末にだけ通知が届かなくなります。ほかの端末の通知は変わりません。このページから、いつでも、もう一度有効にできます。"
          : "「有効にする」を押すと、新しいお知らせやイベントの更新が、この端末に通知されます。通知の許可を求める画面が表示されたら、「許可」を押してください。"}
      </AccountConfirmDialog>

      {platform === "ios" ? <IosSteps /> : null}
      {platform === "android" ? <AndroidSteps /> : null}
      {platform === "other" ? <OtherSteps /> : null}

      <div className="space-y-2">
        <h3 className="text-lg font-bold text-black">通知が届かないとき</h3>
        <p className="text-sm leading-6 text-black">
          通知の設定が完了しているか確認してください。集中モードや端末の通知設定によって、通知に気づきにくい場合もあります。
        </p>
      </div>
    </div>
  );
}

/**
 * iPhone向けの手順。
 */
function IosSteps() {
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border border-blue-300 bg-blue-50 p-4">
        <h3 className="text-lg font-bold text-blue-900">初めて通知を設定する方（iPhone）</h3>
        <p className="text-sm leading-6 text-slate-800">
          iPhoneの方は、ホーム画面に追加したクラブアプリのアイコンを押してから操作してください。
        </p>
        <ol className="list-decimal space-y-1 pl-6 text-sm leading-6 text-slate-800 marker:font-bold marker:text-blue-800">
          <li>上の「通知を有効にする」を押します。</li>
          <li>通知の許可を求める画面が表示されたら、「許可」を押します。</li>
          <li>このページに「通知設定が完了しました」と表示されたら完了です。</li>
        </ol>
      </div>
      <div className="space-y-2 rounded-lg border border-blue-300 bg-blue-50 p-4">
        <h3 className="text-lg font-bold text-blue-900">
          以前「許可しない」を選んだ方・通知をオフにした方（iPhone）
        </h3>
        <ol className="list-decimal space-y-1 pl-6 text-sm leading-6 text-slate-800 marker:font-bold marker:text-blue-800">
          <li>iPhoneのホーム画面から、歯車のマークの「設定」を開きます。</li>
          <li>「通知」を押します。</li>
          <li>一覧から、ホーム画面に追加したクラブアプリの名前（例：「ARAO U-12」）を探して押します。</li>
          <li>「通知を許可」をオンにします。</li>
          <li>アイコンに未読件数を表示したい場合は、「バッジ」もオンにします。</li>
          <li>ホーム画面のクラブアプリのアイコンから、このページに戻ります。</li>
          <li>「通知を有効にする」を押して、設定を完了してください。</li>
        </ol>
      </div>
      <div className="space-y-2">
        <h3 className="text-lg font-bold text-black">設定の一覧にクラブアプリが見つからないとき</h3>
        <p className="text-sm leading-6 text-black">
          ホーム画面のクラブアプリのアイコンから開き、このページの「通知を有効にする」を押してください。
        </p>
      </div>
    </div>
  );
}

/**
 * Android向けの手順。
 */
function AndroidSteps() {
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <h3 className="text-lg font-bold text-emerald-900">初めて通知を設定する方（Android）</h3>
        <ol className="list-decimal space-y-1 pl-6 text-sm leading-6 text-slate-800 marker:font-bold marker:text-emerald-800">
          <li>上の「通知を有効にする」を押します。</li>
          <li>通知の許可を求める画面が表示されたら、「許可」を押します。</li>
          <li>このページに「通知設定が完了しました」と表示されたら完了です。</li>
        </ol>
      </div>
      <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <h3 className="text-lg font-bold text-emerald-900">
          以前「許可しない」を選んだ方・通知をオフにした方（Android）
        </h3>
        <ol className="list-decimal space-y-1 pl-6 text-sm leading-6 text-slate-800 marker:font-bold marker:text-emerald-800">
          <li>スマホの「設定」を開き、「アプリ」を押します。</li>
          <li>一覧から、ホーム画面に追加したクラブアプリの名前（例：「ARAO U-12」）を探して押します。見つからないときは「Chrome」を押します。</li>
          <li>「通知」を押して、通知をオンにします。</li>
          <li>クラブアプリを開き直して、このページに戻ります。</li>
          <li>「通知を有効にする」を押して、設定を完了してください。</li>
        </ol>
        <p className="text-xs leading-5 text-slate-600">
          ※機種によって、ボタンの名前や位置が異なる場合があります。
        </p>
      </div>
    </div>
  );
}

/**
 * iPhone・Android以外の端末向けの案内。
 */
function OtherSteps() {
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <h3 className="text-lg font-bold text-black">通知を設定する方</h3>
      <ol className="list-decimal space-y-1 pl-6 text-sm leading-6 text-slate-800">
        <li>上の「通知を有効にする」を押します。</li>
        <li>通知の許可を求める画面が表示されたら、「許可」を押します。</li>
        <li>このページに「通知設定が完了しました」と表示されたら完了です。</li>
      </ol>
      <p className="text-xs leading-5 text-slate-600">
        ※以前「許可しない」を選んだ場合は、ブラウザーの設定で、このサイトの通知を「許可」に変更してください。
      </p>
    </div>
  );
}
