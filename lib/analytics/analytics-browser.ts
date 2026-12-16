// lib/analytics/analytics-browser.ts
// GA4の制御に渡す、実際のブラウザー(window・document・localStorage)の機能。クライアント側でだけ呼ぶ

import type {
  AnalyticsRuntimeConfig, // 計測の設定の型
} from "@/lib/analytics/analytics-config";
import type {
  AnalyticsEnvironment, // GA4の制御が使うブラウザー機能の型
} from "@/lib/analytics/analytics-controller";

/** 【追加】ホーム画面などで設定を開くための、windowイベント名(フッターのボタン → 同意の表示)。 */
export const ANALYTICS_OPEN_SETTINGS_EVENT = "analytics:open-settings";

/** 【追加】除外の切り替えなどで、フッターの設定ボタンの表示を更新するための、windowイベント名。 */
export const ANALYTICS_STATE_CHANGED_EVENT = "analytics:state-changed";

/**
 * 【追加】document.cookie の文字列から、GA4が使う解析用Cookieの名前だけを取り出す。
 * 対象は _ga、_ga_<ID>、_gid、_gat…だけ。認証Cookie(sb-…など)は、対象外。
 * @param cookieString document.cookie の値。
 * @returns 削除対象のCookie名。
 */
export function listAnalyticsCookieNames(cookieString: string): string[] {
  return cookieString
    .split(";")
    .map((pair) => pair.split("=")[0].trim()) // Cookie名だけを取り出す
    .filter((name) => /^_ga($|_[A-Za-z0-9]+$)/.test(name) || /^_gid$/.test(name) || /^_gat($|_)/.test(name));
}

/**
 * 【追加】Cookieを削除するときに試す、ドメインの候補(未指定・ホスト・親ドメイン)。
 * @param hostname 現在のホスト名。
 * @returns ドメイン指定の候補(未指定は undefined)。
 */
export function listCookieDomainCandidates(hostname: string): (string | undefined)[] {
  const labels = hostname.split("."); // ドメインの区切り
  const candidates: (string | undefined)[] = [undefined]; // まず、ドメイン指定なし
  for (let index = 0; index <= labels.length - 2; index += 1) {
    candidates.push(`.${labels.slice(index).join(".")}`); // example.com 以上の親ドメイン
  }
  return candidates;
}

/**
 * 【追加】実際のブラウザーの機能から、GA4の制御に渡す環境を作る。
 * @param config 計測の設定。
 * @returns GA4の制御が使うブラウザー機能。
 */
export function createBrowserAnalyticsEnvironment(
  config: AnalyticsRuntimeConfig,
): AnalyticsEnvironment {
  return {
    config,
    hostname: () => window.location.hostname,
    origin: () => window.location.origin,
    search: () => window.location.search,
    referrer: () => document.referrer,
    now: () => new Date(), // 現在の日時
    storage: {
      // サーバー描画中に作っても安全なように、呼ばれたときにだけ window を参照する
      getItem: (key: string) => window.localStorage.getItem(key),
      setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
      removeItem: (key: string) => window.localStorage.removeItem(key),
    },
    get target() {
      return window as unknown as Record<string, unknown>; // 呼ばれたときにだけ window を参照する
    },
    loadScript(src: string): void {
      const script = document.createElement("script"); // gtag.jsの要素
      script.async = true;
      script.src = src;
      script.onerror = () => {
        // 読み込みに失敗しても、ページの表示・操作には影響させない
      };
      document.head.appendChild(script); // 要素の追加メソッド
    },
    clearAnalyticsCookies(): void {
      const names = listAnalyticsCookieNames(document.cookie); // 解析用Cookieの名前
      const domains = listCookieDomainCandidates(window.location.hostname); // 削除を試すドメイン
      for (const name of names) {
        for (const domain of domains) {
          const domainPart = domain ? `; domain=${domain}` : ""; // ドメイン指定
          document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainPart}`; // 期限切れにして削除
        }
      }
    },
  };
}
