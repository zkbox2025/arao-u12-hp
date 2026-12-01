// tests/approve-club-join-request.test.ts
// 参加申請の承認(会員の作成と、登録完了メール。メールはベストエフォート)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  approve: vi.fn(), // 承認のRepository
  clubFindUnique: vi.fn(), // クラブの取得
  sendApproved: vi.fn(), // 登録完了メールの送信
})); // モックをまとめて作る関数

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("@/src/infrastructure/prisma/client", () => ({
  prisma: { club: { findUnique: mocks.clubFindUnique } },
}));
vi.mock("@/src/infrastructure/prisma/repositories/club-join-repository", () => ({
  approveClubJoinRequest: mocks.approve,
}));
vi.mock("@/lib/mail/club-join-mail", () => ({
  sendClubJoinApprovedEmail: mocks.sendApproved,
}));

import { approveClubJoinRequestWithNotice } from "@/src/application/club/join/approve-club-join-request"; // 承認と通知の関数

const input = {
  clubId: "11111111-1111-4111-8111-111111111111",
  actorMembershipId: "22222222-2222-4222-8222-222222222222",
  requestId: "33333333-3333-4333-8333-333333333333",
}; // 試験の入力

describe("参加申請の承認と登録完了メール", () => { // メールの失敗は、承認を取り消さない
  beforeEach(() => { // 各試験の前にモックを戻す
    for (const mock of Object.values(mocks)) {
      mock.mockReset();
    }

    mocks.approve.mockResolvedValue({
      outcome: "APPROVED",
      membershipId: "m",
      name: "山田 花子",
      email: "parent@example.test",
    });
    mocks.clubFindUnique.mockResolvedValue({ name: "ARAO U-12", appBaseUrl: "https://app.example.test" });
    mocks.sendApproved.mockResolvedValue({ outcome: "ACCEPTED" });
  });

  it("承認したら、ログインページのリンクつきで、メールを送る", async () => {
    await expect(approveClubJoinRequestWithNotice(input)).resolves.toEqual({
      outcome: "APPROVED",
      notice: "ACCEPTED",
    });
    expect(mocks.sendApproved).toHaveBeenCalledWith({
      requestId: input.requestId,
      email: "parent@example.test",
      name: "山田 花子",
      clubName: "ARAO U-12",
      loginUrl: "https://app.example.test/club-login",
    });
  });

  it("メールの送信が、拒否・不明・例外でも、承認の結果は、変えない", async () => {
    for (const outcome of ["REJECTED", "UNKNOWN"]) {
      mocks.sendApproved.mockResolvedValueOnce({ outcome });
      await expect(approveClubJoinRequestWithNotice(input)).resolves.toEqual({
        outcome: "APPROVED",
        notice: "FAILED",
      });
    }

    mocks.sendApproved.mockRejectedValueOnce(new Error("secret detail"));
    await expect(approveClubJoinRequestWithNotice(input)).resolves.toEqual({
      outcome: "APPROVED",
      notice: "FAILED",
    });
  });

  it("URLの設定がなければ、メールは送らないが、承認は完了している", async () => {
    mocks.clubFindUnique.mockResolvedValue({ name: "ARAO U-12", appBaseUrl: null });
    vi.stubEnv("APP_BASE_URL", ""); // 環境の既定のURLを空にする標準の関数
    await expect(approveClubJoinRequestWithNotice(input)).resolves.toEqual({
      outcome: "APPROVED",
      notice: "FAILED",
    });
    expect(mocks.sendApproved).not.toHaveBeenCalled();
    vi.unstubAllEnvs(); // 環境変数のモックを戻す標準の関数
  });

  it("承認できなかった理由は、そのまま返し、メールは送らない", async () => {
    for (const outcome of ["NOT_AVAILABLE", "AUTH_NOT_VERIFIED", "IDENTITY_CONFLICT", "ALREADY_MEMBER", "ACTOR_NOT_ACTIVE_OWNER"]) {
      mocks.approve.mockResolvedValueOnce({ outcome });
      await expect(approveClubJoinRequestWithNotice(input)).resolves.toEqual({ outcome });
    }

    expect(mocks.sendApproved).not.toHaveBeenCalled();
  });
});
