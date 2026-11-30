// tests/club-join-rate-limit.test.ts
// 参加リンクの申請の回数制限(IP・メールごとの上限と、記録にハッシュだけを残すこと)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  count: vi.fn(), // 送信記録の件数
  saveLog: vi.fn(), // 送信記録の保存
})); // モックをまとめて作る関数

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("@/src/infrastructure/prisma/client", () => ({
  prisma: { formSubmissionLog: { count: mocks.count } },
}));
vi.mock("@/lib/security/submission-log", () => ({ saveSubmissionLog: mocks.saveLog }));
vi.mock("@/lib/security/hash", () => ({
  hashValue: (value: string) => `h_${[...value].reduce((sum, char) => sum + char.charCodeAt(0), 0)}`,
})); // ハッシュのモック(元の値を含まない文字列にする)

import {
  checkAndRecordClubJoinRateLimit, // 回数制限を確認して記録する関数
  CLUB_JOIN_MAX_PER_EMAIL_IN_ONE_HOUR, // メールごとの上限の定数
  CLUB_JOIN_MAX_PER_IP_IN_TEN_MINUTES, // IPごとの上限の定数
} from "@/lib/security/club-join-rate-limit";

const input = { ip: "203.0.113.1", email: "Parent@Example.test", userAgent: "test" }; // 試験の入力

describe("参加リンクの申請の回数制限", () => { // 上限の判定と記録
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("上限未満なら許可し、ALLOWEDで記録する", async () => {
    mocks.count.mockResolvedValue(0);
    expect(await checkAndRecordClubJoinRateLimit(input)).toEqual({ allowed: true });
    expect(mocks.saveLog).toHaveBeenCalledWith(
      expect.objectContaining({ formType: "CLUB_JOIN_APPLICATION", result: "ALLOWED", reason: null }),
    );
  });

  it("IPの上限に達したら、拒否し、BLOCKEDで記録する", async () => {
    mocks.count.mockImplementation(async (args: { where: { ipHash?: string } }) =>
      args.where.ipHash ? CLUB_JOIN_MAX_PER_IP_IN_TEN_MINUTES : 0,
    );
    expect(await checkAndRecordClubJoinRateLimit(input)).toEqual({ allowed: false });
    expect(mocks.saveLog).toHaveBeenCalledWith(
      expect.objectContaining({ result: "BLOCKED", reason: "TOO_MANY_REQUESTS_BY_IP" }),
    );
  });

  it("メールの上限に達したら、拒否する", async () => {
    mocks.count.mockImplementation(async (args: { where: { emailHash?: string } }) =>
      args.where.emailHash ? CLUB_JOIN_MAX_PER_EMAIL_IN_ONE_HOUR : 0,
    );
    expect(await checkAndRecordClubJoinRateLimit(input)).toEqual({ allowed: false });
    expect(mocks.saveLog).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "TOO_MANY_REQUESTS_BY_EMAIL" }),
    );
  });

  it("許可された記録だけを数え、記録にメール・IPの原文を残さない", async () => {
    mocks.count.mockResolvedValue(0);
    await checkAndRecordClubJoinRateLimit(input);

    for (const call of mocks.count.mock.calls) {
      expect(call[0].where).toMatchObject({ formType: "CLUB_JOIN_APPLICATION", result: "ALLOWED" });
    }

    const saved = JSON.stringify(mocks.saveLog.mock.calls);
    expect(saved).not.toContain("203.0.113.1");
    expect(saved.toLowerCase()).not.toContain("parent@example.test");
  });
});
