// tests/push-notification-policy.test.ts
// 通知を送る条件・文面・失敗の扱い・再送の間隔を確認する

import { describe, expect, it } from "vitest";

import {
  buildPushPayload,//通知の内容を作る関数
  classifyPushSendError,//送信失敗の扱いを分類する関数
  computeNextPushAttemptAt,//次の再送時刻を決める関数
  decidePushNotificationKind,//通知のきっかけを決める関数
  hasPushRelevantChange,//内容・対象の変化を判定する関数
  PUSH_MAX_ATTEMPTS,//処理権の取得回数の上限
} from "@/domain/club/push/push-notification-policy";

describe("decidePushNotificationKind", () => {
  it("新規作成で公開なら CREATED、下書きなら送らない", () => {
    expect(decidePushNotificationKind({ beforeStatus: null, afterStatus: "PUBLISHED", changed: true })).toBe("CREATED");
    expect(decidePushNotificationKind({ beforeStatus: null, afterStatus: "DRAFT", changed: true })).toBeNull();
  });

  it("下書きから公開は、内容が同じでも CREATED", () => {
    expect(decidePushNotificationKind({ beforeStatus: "DRAFT", afterStatus: "PUBLISHED", changed: false })).toBe("CREATED");
  });

  it("公開済みの編集は、変化があるときだけ UPDATED", () => {
    expect(decidePushNotificationKind({ beforeStatus: "PUBLISHED", afterStatus: "PUBLISHED", changed: true })).toBe("UPDATED");
    expect(decidePushNotificationKind({ beforeStatus: "PUBLISHED", afterStatus: "PUBLISHED", changed: false })).toBeNull();
  });

  it("公開から下書きへ戻す保存では送らない", () => {
    expect(decidePushNotificationKind({ beforeStatus: "PUBLISHED", afterStatus: "DRAFT", changed: true })).toBeNull();
  });
});

describe("hasPushRelevantChange", () => {
  const base = {
    title: "練習",
    targetRoles: ["OWNER", "MEMBER"],
    startAt: new Date("2026-12-10T01:00:00Z"),
    location: null,
    attachmentsChanged: false,
  };

  it("同じ内容(並び順・空文字とnull・同時刻の別Date)は変化なし", () => {
    expect(
      hasPushRelevantChange(base, {
        ...base,
        targetRoles: ["MEMBER", "OWNER"],
        startAt: new Date("2026-12-10T01:00:00Z"),
        location: "  ",
      }),
    ).toBe(false);
  });

  it("題名・対象・日時・添付の変更は変化あり", () => {
    expect(hasPushRelevantChange(base, { ...base, title: "試合" })).toBe(true);
    expect(hasPushRelevantChange(base, { ...base, targetRoles: ["OWNER"] })).toBe(true);
    expect(hasPushRelevantChange(base, { ...base, startAt: new Date("2026-12-10T02:00:00Z") })).toBe(true);
    expect(hasPushRelevantChange(base, { ...base, attachmentsChanged: true })).toBe(true);
  });
});

describe("buildPushPayload", () => {
  it("固定文面で、投稿の題名・本文を含まず、クラブ内の詳細画面へ移動する", () => {
    const payload = buildPushPayload({
      contentType: "NOTICE",
      kind: "CREATED",
      clubName: "ARAO U-12",
      clubSlug: "arao",
      contentId: "n1",
    });
    expect(payload.body).toBe("新しいお知らせが公開されました");
    expect(payload.url).toBe("/club/arao/notice/n1");
    expect(payload.title).toBe("ARAO U-12");
  });

  it("イベントの新規・更新の文面と移動先", () => {
    const created = buildPushPayload({ contentType: "EVENT", kind: "CREATED", clubName: "c", clubSlug: "a b", contentId: "e1" });
    const updated = buildPushPayload({ contentType: "EVENT", kind: "UPDATED", clubName: "c", clubSlug: "a", contentId: "e1" });
    expect(created.body).toBe("新しいイベントが公開されました");
    expect(created.url).toBe("/club/a%20b/events/e1");
    expect(updated.body).toBe("イベントが更新されました");
    expect(updated.tag).toBe("event:e1");
  });
});

describe("classifyPushSendError", () => {
  it("404・410は登録の失効として削除対象、400・413は再送しない", () => {
    expect(classifyPushSendError(404)).toBe("GONE");
    expect(classifyPushSendError(410)).toBe("GONE");
    expect(classifyPushSendError(400)).toBe("PERMANENT");
    expect(classifyPushSendError(413)).toBe("PERMANENT");
  });

  it("一時的な失敗(通信エラー・429・5xx・401/403)は再送し、登録を削除しない", () => {
    for (const code of [undefined, 429, 500, 503, 401, 403]) {
      expect(classifyPushSendError(code)).toBe("RETRY");
    }
  });
});

describe("computeNextPushAttemptAt", () => {
  const now = new Date("2026-12-10T00:00:00Z");

  it("回数が増えるほど間隔が延び、上限で打ち切る", () => {
    const first = computeNextPushAttemptAt(1, now)!;
    const second = computeNextPushAttemptAt(2, now)!;
    expect(first.getTime() - now.getTime()).toBe(5 * 60 * 1000);
    expect(second.getTime()).toBeGreaterThan(first.getTime());
    expect(computeNextPushAttemptAt(PUSH_MAX_ATTEMPTS, now)).toBeNull();
  });
});
