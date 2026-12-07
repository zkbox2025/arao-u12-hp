// tests/unread-badge.test.ts
// 未読バッジの数の決め方・通知の案内の帯の表示判定・Service Workerのバッジ更新の確認

import { describe, expect, it } from "vitest";

import { CLUB_SERVICE_WORKER_SOURCE } from "@/app/(club-app)/club/club-service-worker-source";
import {
  shouldShowPushNotice,
  type PushNoticeContext,
} from "@/domain/club/push/push-notice";
import {
  isEventEndedForBadge,
  sumBadgeCount,
} from "@/domain/club/push/unread-badge";

const NOW = new Date("2026-12-07T03:00:00.000Z");

describe("isEventEndedForBadge", () => {
  it("終了日時が過ぎていれば終了済み", () => {
    expect(
      isEventEndedForBadge(
        { startAt: new Date("2026-12-07T00:00:00Z"), endAt: new Date("2026-12-07T02:00:00Z") },
        NOW,
      ),
    ).toBe(true);
  });

  it("終了日時がまだ先なら終了していない(開始後でも)", () => {
    expect(
      isEventEndedForBadge(
        { startAt: new Date("2026-12-07T01:00:00Z"), endAt: new Date("2026-12-07T05:00:00Z") },
        NOW,
      ),
    ).toBe(false);
  });

  it("終了未設定は、開始日時を基準にする", () => {
    expect(
      isEventEndedForBadge({ startAt: new Date("2026-12-07T04:00:00Z"), endAt: null }, NOW),
    ).toBe(false);
    expect(
      isEventEndedForBadge({ startAt: new Date("2026-12-07T02:00:00Z"), endAt: null }, NOW),
    ).toBe(true);
  });
});

describe("sumBadgeCount", () => {
  it("複数クラブを合計する", () => {
    expect(sumBadgeCount([2, 3, 0])).toBe(5);
  });
  it("負数・非数・小数を安全に扱う", () => {
    expect(sumBadgeCount([-1, Number.NaN, 2.9])).toBe(2);
    expect(sumBadgeCount([])).toBe(0);
  });
});

const BASE: PushNoticeContext = {
  isStandalone: false,
  isIos: false,
  pushSupported: true,
  permission: "default",
  setting: null,
  status: "PENDING",
  lastShownLoginKey: null,
  currentLoginKey: "login-1",
};

describe("shouldShowPushNotice", () => {
  it("通知が使えるブラウザーで未設定なら表示する", () => {
    expect(shouldShowPushNotice(BASE)).toBe(true);
  });
  it("iPhoneの通常のブラウザーでは表示しない(ホーム画面への追加を先に案内する)", () => {
    expect(shouldShowPushNotice({ ...BASE, isIos: true })).toBe(false);
  });
  it("iPhoneのホーム画面のアプリでは表示する", () => {
    expect(shouldShowPushNotice({ ...BASE, isIos: true, isStandalone: true })).toBe(true);
  });
  it("未対応の端末・許可が拒否された端末では表示しない", () => {
    expect(shouldShowPushNotice({ ...BASE, pushSupported: false })).toBe(false);
    expect(shouldShowPushNotice({ ...BASE, permission: "denied" })).toBe(false);
  });
  it("既に有効・停止にした端末では表示しない", () => {
    expect(shouldShowPushNotice({ ...BASE, setting: "ENABLED" })).toBe(false);
    expect(shouldShowPushNotice({ ...BASE, setting: "STOPPED" })).toBe(false);
  });
  it("今後表示しないは出さない", () => {
    expect(shouldShowPushNotice({ ...BASE, status: "DISMISSED" })).toBe(false);
  });
  it("あとでは、同じログインの間は出さず、次のログインで出す", () => {
    const deferred = { ...BASE, status: "DEFERRED" as const, lastShownLoginKey: "login-1" };
    expect(shouldShowPushNotice(deferred)).toBe(false);
    expect(shouldShowPushNotice({ ...deferred, currentLoginKey: "login-2" })).toBe(true);
  });
});

describe("Service Worker のバッジ更新", () => {
  it("通知を必ず表示し、バッジ更新と並行して行う", () => {
    expect(CLUB_SERVICE_WORKER_SOURCE).toContain("showNotification(title, options)");
    expect(CLUB_SERVICE_WORKER_SOURCE).toContain("updateBadge()");
    expect(CLUB_SERVICE_WORKER_SOURCE).toContain("/club/unread-badge");
  });
  it("画面の読み込み(fetchイベント)は扱わない", () => {
    expect(CLUB_SERVICE_WORKER_SOURCE).not.toContain('addEventListener("fetch"');
  });
});
