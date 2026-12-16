// lib/analytics/analytics-controller.ts
// 公開HPのGA4を、同意・除外・許可ページの条件がそろったときだけ読み込み、page_viewを送る制御(React・DOMに依存しない)

import {
  isAllowedAnalyticsHost, // 計測を許可したホストかを返す関数
  type AnalyticsRuntimeConfig, // 計測の設定の型
} from "@/lib/analytics/analytics-config";
import {
  ANALYTICS_CONSENT_STORAGE_KEY, // 同意の保存キー
  readConsentStatus, // 保存された同意の状態を求める関数
  serializeConsent, // 同意を保存する文字列にする関数
  type AnalyticsConsentChoice, // 同意の選択の型
  type AnalyticsConsentStatus, // 同意の状態の型
} from "@/lib/analytics/analytics-consent";
import {
  resolveAnalyticsPage, // 計測対象のページかを判定する関数
} from "@/lib/analytics/analytics-scope";
import {
  buildSafePageLocation, // 送信用のURLを作る関数
  buildSafeReferrer, // 送信用の参照元を作る関数
} from "@/lib/analytics/analytics-url";

/** 【追加】テスト端末の除外を保存する、ローカルストレージのキー。 */
export const ANALYTICS_EXCLUDE_STORAGE_KEY = "arao-analytics-exclude";

/** 【追加】テスト端末の除外を切り替える、URLのクエリ名(on=除外する、off=除外を解除)。 */
export const ANALYTICS_EXCLUDE_QUERY_KEY = "analytics_exclude";

/** 【追加】GA4の解析用Cookieの有効期間(秒)。同意の有効期間(6か月)に合わせる。 */
const GA_COOKIE_EXPIRES_SECONDS = 60 * 60 * 24 * 183;

/**
 * 【追加】コントローラーが使う、ブラウザーの機能(テストでは偽物に差し替える)。
 */
export type AnalyticsEnvironment = {
  config: AnalyticsRuntimeConfig; // 計測の設定
  hostname: () => string; // 現在のホスト名
  origin: () => string; // 現在のオリジン
  search: () => string; // 現在のクエリ文字列
  referrer: () => string; // document.referrer
  now: () => Date; // 現在の日時
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">; // ローカルストレージ
  target: Record<string, unknown>; // window相当(dataLayer・gtag・停止フラグを置く)
  loadScript: (src: string) => void; // gtag.jsを読み込む関数
  clearAnalyticsCookies: () => void; // 解析用Cookieを削除する関数
};

/**
 * 【追加】コントローラーの公開メソッド。
 */
export type AnalyticsController = {
  isEligible: () => boolean; // 計測を検討してよい環境か(許可ホストで、除外されていない)
  applyExclusionQuery: () => boolean; // 除外の切り替えを適用する。適用したらtrue
  getStatus: () => AnalyticsConsentStatus; // 現在の同意の状態
  setConsent: (choice: AnalyticsConsentChoice) => void; // 許可・拒否を保存し、反映する
  pageChanged: (pathname: string) => void; // ページの表示・遷移を知らせる
  suspend: () => void; // 計測を止める(画面を離れる・計測対象外のページ)
  subscribe: (listener: () => void) => () => void; // 同意・除外の変化を購読する(解除関数を返す)
};

/** 【追加】計測関数gtagの型(dataLayerへ引数を積む)。 */
type GtagFunction = (...args: unknown[]) => void;

/**
 * 【追加】GA4の制御を作る。
 * 計測の条件: 許可ホスト・除外されていない・同意済み・許可したページ。いずれかが欠けるときは、何も読み込まず送らない。
 * 失敗しても例外を投げない(ページの表示・操作に影響させない)。
 * @param env ブラウザーの機能と設定。
 * @returns 制御のメソッド。
 */
export function createAnalyticsController(env: AnalyticsEnvironment): AnalyticsController {
  const measurementId = env.config.measurementId; // 測定ID
  const disableKey = `ga-disable-${measurementId}`; // GA4の停止フラグ名
  let memoryConsent: AnalyticsConsentChoice | null = null; // ストレージが使えない環境用の、一時的な選択
  let loaded = false; // gtag.jsの読み込みを始めたか
  let currentPathname = ""; // 現在のパス
  let hasNavigated = false; // 最初のパスから移動したか(移動後は document.referrer を使わない)
  let lastSentPath: string | null = null; // 最後に送ったパス(重複防止)
  let lastSafeLocation: string | null = null; // 最後に送った安全なURL(次の参照元)
  const listeners = new Set<() => void>(); // 同意・除外の変化を知らせる先

  /** 同意・除外が変わったことを、購読先へ知らせる。 */
  function notify(): void { // 変化の通知関数
    listeners.forEach((listener) => listener()); // 各購読先の呼び出し
  }

  /** ストレージの読み出しに失敗したら null を返す。 */
  function safeGet(key: string): string | null { // 安全な読み出し関数
    try {
      return env.storage.getItem(key); // ストレージの読み出しメソッド
    } catch {
      return null;
    }
  }

  /** ストレージへの保存に失敗しても、例外にしない。 */
  function safeSet(key: string, value: string): void { // 安全な保存関数
    try {
      env.storage.setItem(key, value); // ストレージの保存メソッド
    } catch {
      // 保存できない環境では、このページの表示中だけ選択を保持する
    }
  }

  /** 除外されているか(この端末・ブラウザで除外を有効にしたか)。 */
  function isExcluded(): boolean { // 除外の判定関数
    return safeGet(ANALYTICS_EXCLUDE_STORAGE_KEY) === "1";
  }

  /** 現在の同意の状態。期限切れは未選択として扱い、古い記録を消す。 */
  function getStatus(): AnalyticsConsentStatus { // 同意の状態を返す関数
    const status = readConsentStatus(safeGet(ANALYTICS_CONSENT_STORAGE_KEY), env.now()); // 保存された選択の判定
    if (status !== "unset") {
      return status;
    }
    return memoryConsent ?? "unset";
  }

  /** 計測を検討してよい環境か。 */
  function isEligible(): boolean { // 計測対象の環境かを返す関数
    return isAllowedAnalyticsHost(env.hostname(), env.config) && !isExcluded();
  }

  /** gtagを用意する(dataLayerへ、引数オブジェクトのまま積む)。 */
  function ensureGtag(): GtagFunction { // gtag関数を用意する関数
    const target = env.target; // window相当
    if (!Array.isArray(target.dataLayer)) {
      target.dataLayer = []; // 計測用の配列
    }
    if (typeof target.gtag !== "function") {
      target.gtag = function gtag() { // gtag.jsが読む形式で積む関数(argumentsのまま積む必要がある)
        // eslint-disable-next-line prefer-rest-params -- gtag.jsはargumentsオブジェクトを要求する
        (target.dataLayer as unknown[]).push(arguments); // 配列への追加メソッド
      };
    }
    return target.gtag as GtagFunction;
  }

  /** gtag.jsを一度だけ読み込み、設定する。 */
  function loadOnce(): void { // 初回の読み込み関数
    if (loaded) {
      return;
    }
    loaded = true;
    const gtag = ensureGtag(); // gtag関数
    gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "granted",
    }); // 広告関連は常に拒否。解析だけ許可(同意済みのときだけ、ここへ来る)
    gtag("js", new Date()); // 計測の開始時刻
    gtag("config", measurementId, {
      send_page_view: false, // page_viewは、自前で各表示1回だけ送る
      allow_google_signals: false, // Googleシグナルは使わない
      allow_ad_personalization_signals: false, // 広告のパーソナライズは使わない
      cookie_expires: GA_COOKIE_EXPIRES_SECONDS, // Cookieの期間を同意の期間に合わせる
      cookie_flags: "SameSite=Lax;Secure",
    });
    env.loadScript(
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`,
    ); // gtag.jsの読み込み(失敗しても、ページには影響しない)
  }

  /** 送信を止める(GA4の停止フラグ)。読み込み済みのタグでも、以後の送信を止める。 */
  function suspend(): void { // 停止の関数
    env.target[disableKey] = true;
    lastSentPath = null;
    lastSafeLocation = null;
  }

  /** 解析用Cookieも含めて、完全に止める(拒否・撤回のとき)。 */
  function revoke(): void { // 撤回の関数
    suspend();
    if (loaded) {
      const gtag = ensureGtag(); // gtag関数
      gtag("consent", "update", { analytics_storage: "denied" }); // 以後のCookie利用を止める
    }
    env.clearAnalyticsCookies(); // 解析用Cookieの削除(認証Cookieは触らない)
  }

  /** 条件がそろっていれば、現在のページのpage_viewを1回送る。 */
  function sendCurrentPageView(): void { // page_view送信の関数
    const page = resolveAnalyticsPage(currentPathname); // 計測対象のページか
    if (!page || !isEligible() || getStatus() !== "granted") {
      suspend(); // 条件が欠けるときは、読み込み済みのタグも止める
      return;
    }
    if (lastSentPath === page.path && env.target[disableKey] !== true) {
      return; // 同じ表示の重複(再描画・二重実行)では、送らない
    }

    loadOnce();
    env.target[disableKey] = false; // 送信を許可する
    const gtag = ensureGtag(); // gtag関数
    const location = buildSafePageLocation(env.origin(), page.path, env.search()); // 安全なURL
    const referrer = hasNavigated
      ? buildSafeReferrer("", env.origin(), lastSafeLocation) // 移動後は、直前の安全なURLだけを使う
      : buildSafeReferrer(env.referrer(), env.origin(), null); // 最初の表示は、外部の参照元(オリジンだけ)
    const pageParams = {
      page_location: location,
      page_title: page.title,
      page_referrer: referrer,
    };
    gtag("set", pageParams); // 以後の自動収集イベントにも、安全な値を使う
    gtag("event", "page_view", pageParams); // 各表示1回のpage_view
    lastSentPath = page.path;
    lastSafeLocation = location.split("?")[0];
  }

  return {
    isEligible,
    getStatus,
    applyExclusionQuery(): boolean {
      const params = new URLSearchParams(env.search()); // 現在のクエリ
      const value = params.get(ANALYTICS_EXCLUDE_QUERY_KEY); // 除外の切り替え値
      if (value !== "on" && value !== "off") {
        return false;
      }
      try {
        if (value === "on") {
          env.storage.setItem(ANALYTICS_EXCLUDE_STORAGE_KEY, "1"); // 除外を有効にする
          revoke(); // すでに読み込み済みなら止め、Cookieも削除する
        } else {
          env.storage.removeItem(ANALYTICS_EXCLUDE_STORAGE_KEY); // 除外を解除する
        }
      } catch {
        // 保存できない環境では、除外を適用できない
      }
      notify();
      return true;
    },
    setConsent(choice: AnalyticsConsentChoice): void {
      memoryConsent = choice;
      safeSet(ANALYTICS_CONSENT_STORAGE_KEY, serializeConsent(choice, env.now())); // 選択の保存
      if (choice === "granted") {
        sendCurrentPageView(); // 同意した時点の現在ページを送る
      } else {
        revoke(); // 拒否・撤回は、計測を止めてCookieを削除する
      }
      notify();
    },
    pageChanged(pathname: string): void {
      if (currentPathname !== "" && pathname !== currentPathname) {
        hasNavigated = true; // 最初のパスから移動した(以後は document.referrer を使わない)
      }
      currentPathname = pathname;
      sendCurrentPageView();
    },
    suspend,
    subscribe(listener: () => void): () => void {
      listeners.add(listener); // 購読の追加
      return () => {
        listeners.delete(listener); // 購読の解除
      };
    },
  };
}
