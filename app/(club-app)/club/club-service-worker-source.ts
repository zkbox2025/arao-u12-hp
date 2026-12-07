// app/(club-app)/club/club-service-worker-source.ts
// クラブアプリのService Worker(通知の表示と、通知を押したときの移動だけ)のソース文字列

/**
 * Service Workerのソース。
 * - 通知の表示と、通知を押したときの画面移動、アイコンの未読バッジの更新だけを行う。
 * - 画面の読み込み(fetchイベント)は扱わず、キャッシュを作らない。バッジの数の取得だけ、保存しない通信で行う(ログイン後の画面・個人情報を保存しない)。
 * - 移動先は、同じサイトの「/club/」配下のパスだけを許可する(外部URL・任意URLは開かない)。
 */
export const CLUB_SERVICE_WORKER_SOURCE = `
"use strict";

const ALLOWED_PATH_PREFIX = "/club/";
const FALLBACK_PATH = "/club/select";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function resolveSafePath(value) {
  try {
    const url = new URL(String(value), self.location.origin);
    if (url.origin !== self.location.origin) {
      return FALLBACK_PATH;
    }
    if (!url.pathname.startsWith(ALLOWED_PATH_PREFIX)) {
      return FALLBACK_PATH;
    }
    return url.pathname + url.search;
  } catch (error) {
    return FALLBACK_PATH;
  }
}

// 未読の数をサーバーから取得し、アイコンのバッジを更新する。失敗・未ログインのときは変えない。
function updateBadge() {
  const nav = self.navigator;
  if (!nav || typeof nav.setAppBadge !== "function") {
    return Promise.resolve();
  }
  return fetch("/club/unread-badge", { cache: "no-store", credentials: "same-origin" })
    .then((response) => (response.ok ? response.json() : null))
    .then((body) => {
      if (!body || typeof body.count !== "number") {
        return undefined;
      }
      if (body.count > 0) {
        return nav.setAppBadge(body.count);
      }
      return typeof nav.clearAppBadge === "function" ? nav.clearAppBadge() : undefined;
    })
    .catch(() => undefined);
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = {};
  }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "クラブからのお知らせ";
  const body = typeof payload.body === "string" && payload.body ? payload.body : "新しい更新があります。";
  const options = {
    body: body,
    icon: "/club-app/icon-192.png",
    data: { path: resolveSafePath(payload.url) },
  };
  if (typeof payload.tag === "string" && payload.tag) {
    options.tag = payload.tag;
  }
  // 通知の表示を最優先にし、バッジの更新に失敗しても通知は必ず出す(サイレントPushにしない)
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      updateBadge(),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = resolveSafePath(event.notification.data && event.notification.data.path);
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          return client.focus().then((focused) => {
            if ("navigate" in focused) {
              return focused.navigate(target);
            }
            return undefined;
          });
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
`;
