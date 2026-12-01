// tests/confirm-club-join.test.ts
// 確認メールのボタンの処理(トークン検証・数字の発行・使用済みリンク・期限切れ・固定の結果)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  verify: vi.fn(), // 確認メールのトークンの検証
  signedIn: vi.fn(), // ログイン中のユーザーid
  latest: vi.fn(), // 本人の最新の申請
  confirm: vi.fn(), // 数字の発行
})); // モックをまとめて作る関数

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("@/src/infrastructure/supabase/club-join-confirm", () => ({
  verifyClubJoinConfirmation: mocks.verify,
  getSignedInClubJoinUserId: mocks.signedIn,
}));
vi.mock("@/src/infrastructure/prisma/repositories/club-join-repository", () => ({
  findLatestClubJoinRequestForAuthUser: mocks.latest,
  confirmClubJoinRequestEmail: mocks.confirm,
}));

import { confirmClubJoin } from "@/src/application/club/join/confirm-club-join"; // 確認メールのボタンの処理をする関数

const AUTH_ID = "44444444-4444-4444-8444-444444444444";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";
const ownRequest = { requestId: REQUEST_ID, status: "AWAITING_EMAIL_CONFIRMATION" }; // 本人の申請の例

describe("確認メールのボタンの処理", () => { // 固定の結果への変換
  beforeEach(() => { // 各試験の前にモックを戻す
    for (const mock of Object.values(mocks)) {
      mock.mockReset();
    }

    mocks.verify.mockResolvedValue({ outcome: "VERIFIED", authUserId: AUTH_ID });
    mocks.latest.mockResolvedValue(ownRequest);
    mocks.confirm.mockResolvedValue({
      outcome: "ISSUED",
      verificationCode: "123456",
      codeExpiresAt: new Date(),
    });
  });

  it("確認できたら、本人の申請に、数字を発行する(数字は、結果に含めない)", async () => {
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({ outcome: "CONFIRMED" });
    expect(mocks.latest).toHaveBeenCalledWith({ authUserId: AUTH_ID });
    expect(mocks.confirm).toHaveBeenCalledWith({ requestId: REQUEST_ID, authUserId: AUTH_ID });
  });

  it("発行済みの数字も、同じ成功にする(冪等)", async () => {
    mocks.confirm.mockResolvedValue({
      outcome: "ALREADY_ISSUED",
      verificationCode: "123456",
      codeExpiresAt: new Date(),
    });
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({ outcome: "CONFIRMED" });
  });

  it("トークンが使えず、ログイン中の本人に申請があれば、状況ページへ案内する", async () => {
    mocks.verify.mockResolvedValue({ outcome: "INVALID" });
    mocks.signedIn.mockResolvedValue(AUTH_ID);
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({
      outcome: "ALREADY_SIGNED_IN",
    });
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("トークンが使えず、未ログインなら、リンクが使えない結果にする", async () => {
    mocks.verify.mockResolvedValue({ outcome: "INVALID" });
    mocks.signedIn.mockResolvedValue(null);
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({
      outcome: "LINK_INVALID",
    });
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("確認したユーザーに申請がなければ、何も発行しない", async () => {
    mocks.latest.mockResolvedValue(null);
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({
      outcome: "LINK_INVALID",
    });
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("期限切れは、期限切れ。承認済み・却下済みは、状況ページへ案内する", async () => {
    mocks.confirm.mockResolvedValueOnce({ outcome: "REJECTED", violation: "CONFIRMATION_EXPIRED" });
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({ outcome: "EXPIRED" });

    mocks.confirm.mockResolvedValueOnce({ outcome: "REJECTED", violation: "CODE_EXPIRED" });
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({ outcome: "EXPIRED" });

    mocks.confirm.mockResolvedValueOnce({
      outcome: "REJECTED",
      violation: "NOT_AWAITING_CONFIRMATION",
    });
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({
      outcome: "ALREADY_SIGNED_IN",
    });
  });

  it("申請が見つからない・数字を作れない場合は、固定の結果にする", async () => {
    mocks.confirm.mockResolvedValueOnce({ outcome: "NOT_FOUND" });
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({
      outcome: "LINK_INVALID",
    });

    mocks.confirm.mockResolvedValueOnce({ outcome: "CODE_GENERATION_FAILED" });
    await expect(confirmClubJoin({ tokenHash: "hash" })).resolves.toEqual({ outcome: "FAILED" });
  });
});
