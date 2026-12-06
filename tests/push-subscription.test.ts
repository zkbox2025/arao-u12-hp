// tests/push-subscription.test.ts
// 通知の受信登録の入力検証・端末判定・Service Workerのソースを確認する

import { describe, expect, it } from "vitest";

import {
  decidePushAvailability,//環境から案内する状態を決める関数
  detectPushPlatform,//端末の種類を判定する関数
  type PushEnvironment,//通知に関する環境の型
} from "@/domain/club/push/push-environment";
import {
  isAllowedPushEndpoint,//endpointが許可したプッシュサービスかを判定する関数
  validatePushSubscriptionInput,//受信登録の入力を検証する関数
  vapidPublicKeyToBytes,//VAPID公開鍵をバイト列へ変換する関数
} from "@/domain/club/push/push-subscription";
import {
  CLUB_SERVICE_WORKER_SOURCE,//Service Workerのソース文字列
} from "@/app/(club-app)/club/club-service-worker-source";

/** 正しい受信登録の例。 */
const validSubscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ", auth: "tBHItJI5svbpez7KI4CCXg" },
};

/** 基準となる環境。 */
const baseEnvironment: PushEnvironment = {
  platform: "android",
  isStandalone: false,
  isSecureContext: true,
  hasServiceWorker: true,
  hasPushManager: true,
  hasNotification: true,
  permission: "default",
  hasPublicKey: true,
};

describe("validatePushSubscriptionInput", () => {
  it("正しい受信登録を受け付ける", () => {
    const result = validatePushSubscriptionInput(validSubscription); // 検証する関数
    expect(result.ok).toBe(true);
  });

  it.each([
    ["null", null],
    ["鍵なし", { endpoint: validSubscription.endpoint }],
    ["httpのURL", { ...validSubscription, endpoint: "http://fcm.googleapis.com/x" }],
    ["許可外のホスト", { ...validSubscription, endpoint: "https://evil.example.com/x" }],
    ["内部アドレス", { ...validSubscription, endpoint: "https://127.0.0.1/x" }],
    ["ホスト名の偽装", { ...validSubscription, endpoint: "https://fcm.googleapis.com.evil.com/x" }],
    ["認証情報つき", { ...validSubscription, endpoint: "https://u:p@fcm.googleapis.com/x" }],
    ["別ポート", { ...validSubscription, endpoint: "https://fcm.googleapis.com:8443/x" }],
    ["不正な鍵文字", { ...validSubscription, keys: { p256dh: "a b", auth: "x" } }],
    ["鍵が文字列でない", { ...validSubscription, keys: { p256dh: 1, auth: "x" } }],
  ])("拒否する: %s", (_name, input) => {
    expect(validatePushSubscriptionInput(input).ok).toBe(false);
  });

  it("Apple・Firefox・Windowsのプッシュサービスは許可する", () => {
    expect(isAllowedPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc")).toBe(true);
  });
});

describe("vapidPublicKeyToBytes", () => {
  it("base64urlをバイト列へ変換する", () => {
    expect(Array.from(vapidPublicKeyToBytes("AQID"))).toEqual([1, 2, 3]);
    expect(Array.from(vapidPublicKeyToBytes("-_8"))).toEqual([251, 255]);
  });
});

describe("detectPushPlatform", () => {
  it("iPhone・iPadOS・Android・その他を判定する", () => {
    expect(detectPushPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", "iPhone", 5)).toBe("ios");
    expect(detectPushPlatform("Mozilla/5.0 (Macintosh)", "MacIntel", 5)).toBe("ios");
    expect(detectPushPlatform("Mozilla/5.0 (Macintosh)", "MacIntel", 0)).toBe("other");
    expect(detectPushPlatform("Mozilla/5.0 (Linux; Android 14)", "Linux armv8l", 5)).toBe("android");
  });
});

describe("decidePushAvailability", () => {
  it("iPhoneで、ホーム画面のアプリでなければ、ホーム画面の案内にする", () => {
    expect(decidePushAvailability({ ...baseEnvironment, platform: "ios" })).toBe("NEEDS_HOME_SCREEN");
  });

  it("iPhoneでも、ホーム画面のアプリなら設定できる", () => {
    expect(
      decidePushAvailability({ ...baseEnvironment, platform: "ios", isStandalone: true }),
    ).toBe("AVAILABLE");
  });

  it("Androidには、ホーム画面の追加を要求しない", () => {
    expect(decidePushAvailability(baseEnvironment)).toBe("AVAILABLE");
  });

  it("拒否されている場合はDENIEDにする", () => {
    expect(decidePushAvailability({ ...baseEnvironment, permission: "denied" })).toBe("DENIED");
  });

  it("未対応・HTTPでない・公開鍵なしはUNSUPPORTEDにする", () => {
    expect(decidePushAvailability({ ...baseEnvironment, hasPushManager: false })).toBe("UNSUPPORTED");
    expect(decidePushAvailability({ ...baseEnvironment, isSecureContext: false })).toBe("UNSUPPORTED");
    expect(decidePushAvailability({ ...baseEnvironment, hasPublicKey: false })).toBe("UNSUPPORTED");
  });
});

describe("CLUB_SERVICE_WORKER_SOURCE", () => {
  it("fetchを扱わず、キャッシュを作らない", () => {
    expect(CLUB_SERVICE_WORKER_SOURCE).not.toContain("addEventListener(\"fetch\"");
    expect(CLUB_SERVICE_WORKER_SOURCE).not.toContain("caches.");
  });

  it("移動先を /club/ 配下の同一サイトに限定する", () => {
    expect(CLUB_SERVICE_WORKER_SOURCE).toContain("url.origin !== self.location.origin");
    expect(CLUB_SERVICE_WORKER_SOURCE).toContain("startsWith(ALLOWED_PATH_PREFIX)");
  });

  it("JavaScriptとして構文が正しい", () => {
    expect(() => new Function(CLUB_SERVICE_WORKER_SOURCE)).not.toThrow(); // 構文だけを確認する(実行しない)
  });
});

import {
  buildPushDeviceSettingKey,//保存キーを作る関数
  readPushDeviceSetting,//通知の意思を読む関数
  shouldRestorePushSubscription,//自動復元してよいかを判定する関数
  writePushDeviceSetting,//通知の意思を保存する関数
} from "@/domain/club/push/push-device-setting";

/** テスト用の保存先を作る。 */
function createMemoryStorage() {
  const map = new Map<string, string>(); // 保存内容
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("通知の意思と自動復元", () => {
  it("利用者ごとに保存し、別の利用者へ引き継がない", () => {
    const storage = createMemoryStorage(); // 保存先を作る関数
    writePushDeviceSetting(storage, "userA", "ENABLED");
    expect(readPushDeviceSetting(storage, "userA")).toBe("ENABLED");
    expect(readPushDeviceSetting(storage, "userB")).toBeNull();
    expect(buildPushDeviceSettingKey("userA")).not.toBe(buildPushDeviceSettingKey("userB"));
  });

  it("壊れた値・読めない保存先はnullにする", () => {
    const storage = createMemoryStorage(); // 保存先を作る関数
    storage.setItem(buildPushDeviceSettingKey("u"), "x");
    expect(readPushDeviceSetting(storage, "u")).toBeNull();
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(readPushDeviceSetting(broken, "u")).toBeNull();
    expect(writePushDeviceSetting(broken, "u", "ENABLED")).toBe(false);
  });

  it("有効にした・許可済み・登録が残っている場合だけ復元する", () => {
    expect(shouldRestorePushSubscription("ENABLED", "granted", true)).toBe(true);
    expect(shouldRestorePushSubscription("STOPPED", "granted", true)).toBe(false);
    expect(shouldRestorePushSubscription(null, "granted", true)).toBe(false);
    expect(shouldRestorePushSubscription("ENABLED", "default", true)).toBe(false);
    expect(shouldRestorePushSubscription("ENABLED", "denied", true)).toBe(false);
    expect(shouldRestorePushSubscription("ENABLED", "granted", false)).toBe(false);
  });
});
