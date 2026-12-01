// src/infrastructure/supabase/club-join-confirm.test.ts
// 参加申請の確認メールのトークン検証の単体テスト(Authは、モックにする)。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

vi.mock("server-only", () => ({})); // server-onlyを無効にして、試験から読めるようにする

const verifyOtp = vi.fn(); // トークン検証のモック
const getUser = vi.fn(); // ユーザー取得のモック

vi.mock("@/src/infrastructure/supabase/server", () => ({
  createClient: async () => ({ auth: { verifyOtp, getUser } }), // Authのモックを返す関数
}));

import {
  getSignedInClubJoinUserId, // ログイン中のユーザーidを返す関数
  verifyClubJoinConfirmation, // 確認メールのトークンを検証する関数
} from "./club-join-confirm";

const userId = "11111111-1111-4111-8111-111111111111"; // 試験用のユーザーid

describe("確認メールのトークンの検証", () => { // verifyOtpの結果の扱い
  beforeEach(() => { // 各試験の前にモックを戻す
    verifyOtp.mockReset();
    getUser.mockReset();
  });

  it("確認済みのユーザーが返れば、成功にする(signupで検証する)", async () => {
    verifyOtp.mockResolvedValue({
      data: { user: { id: userId, email_confirmed_at: "2026-12-01T00:00:00Z" } },
      error: null,
    });

    await expect(verifyClubJoinConfirmation("token-hash-0123456789")).resolves.toEqual({
      outcome: "VERIFIED",
      authUserId: userId,
    });
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "token-hash-0123456789", type: "signup" });
  });

  it("エラー・未確認・不正なid・例外は、理由を含まない失敗にする", async () => {
    const cases = [
      { data: { user: null }, error: { message: "secret detail" } },
      { data: { user: { id: userId, email_confirmed_at: null } }, error: null },
      { data: { user: { id: "not-a-uuid", email_confirmed_at: "x" } }, error: null },
    ];

    for (const result of cases) {
      verifyOtp.mockResolvedValueOnce(result);
      await expect(verifyClubJoinConfirmation("token-hash-0123456789")).resolves.toEqual({
        outcome: "INVALID",
      });
    }

    verifyOtp.mockRejectedValueOnce(new Error("network"));
    await expect(verifyClubJoinConfirmation("token-hash-0123456789")).resolves.toEqual({
      outcome: "INVALID",
    });
  });

  it("ログイン中のユーザーidは、Authが返したときだけ返す", async () => {
    getUser.mockResolvedValueOnce({ data: { user: { id: userId } }, error: null });
    await expect(getSignedInClubJoinUserId()).resolves.toBe(userId);

    getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: "x" } });
    await expect(getSignedInClubJoinUserId()).resolves.toBeNull();
  });
});
