// src/infrastructure/supabase/club-join-auth.test.ts
// 確認前のAuthユーザーの作成・取り消し(結果の検証・安全条件・固定の結果)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  generateLink: vi.fn(), // リンクの生成(確認前のユーザーの作成)
  getUserById: vi.fn(), // idでの取得
  deleteUser: vi.fn(), // ユーザーの削除
})); // モックをまとめて作る関数

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("@/src/infrastructure/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        generateLink: mocks.generateLink,
        getUserById: mocks.getUserById,
        deleteUser: mocks.deleteUser,
      },
    },
  }),
}));
vi.mock("@supabase/supabase-js", () => ({
  isAuthApiError: (error: unknown) =>
    typeof error === "object" && error !== null && "code" in error, // Authのエラーかの判定(試験用の簡易版)
}));

import {
  createUnconfirmedClubJoinAuthUser, // 確認前のAuthユーザーを作る関数
  deleteUnconfirmedClubJoinAuthUser, // 確認前のAuthユーザーを取り消す関数
} from "./club-join-auth";

const AUTH_ID = "44444444-4444-4444-8444-444444444444";
const EMAIL = "parent@example.test";
const TOKEN_HASH = "abcdefghijklmnopqrstuvwxyz012345";

/**
 * 正常なgenerateLinkの応答を作る。
 * @param overrides 上書きする項目。
 * @returns 応答。
 */
function okResponse(overrides: { user?: object; properties?: object } = {}) {
  return {
    data: {
      user: { id: AUTH_ID, email: EMAIL, email_confirmed_at: null, ...overrides.user },
      properties: { verification_type: "signup", hashed_token: TOKEN_HASH, ...overrides.properties },
    },
    error: null,
  };
}

describe("確認前のAuthユーザーの作成", () => { // 結果の検証
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUserById.mockResolvedValue({
      data: { user: { id: AUTH_ID, email: EMAIL, email_confirmed_at: null, last_sign_in_at: null } },
      error: null,
    });
    mocks.deleteUser.mockResolvedValue({ error: null });
  });

  it("signupのリンクを、メール・パスワードつきで作り、idとトークンを返す", async () => {
    mocks.generateLink.mockResolvedValue(okResponse());
    expect(await createUnconfirmedClubJoinAuthUser({ email: " Parent@Example.TEST ", password: "abcd1234" })).toEqual({
      outcome: "CREATED",
      authUserId: AUTH_ID,
      confirmationTokenHash: TOKEN_HASH,
    });
    expect(mocks.generateLink).toHaveBeenCalledWith({ type: "signup", email: EMAIL, password: "abcd1234" });
  });

  it("既存のメール・弱いパスワード・その他の失敗を、区別して返す(原文は返さない)", async () => {
    mocks.generateLink.mockResolvedValueOnce({ data: null, error: { code: "email_exists", message: "raw" } });
    expect(await createUnconfirmedClubJoinAuthUser({ email: EMAIL, password: "abcd1234" })).toEqual({
      outcome: "EMAIL_EXISTS",
    });
    mocks.generateLink.mockResolvedValueOnce({ data: null, error: { code: "weak_password", message: "raw" } });
    expect(await createUnconfirmedClubJoinAuthUser({ email: EMAIL, password: "abcd1234" })).toEqual({
      outcome: "WEAK_PASSWORD",
    });
    mocks.generateLink.mockResolvedValueOnce({ data: null, error: { code: "unexpected", message: "raw-detail" } });
    const failed = await createUnconfirmedClubJoinAuthUser({ email: EMAIL, password: "abcd1234" });
    expect(failed).toEqual({ outcome: "FAILED" });
    mocks.generateLink.mockRejectedValueOnce(new Error("network raw-detail"));
    expect(await createUnconfirmedClubJoinAuthUser({ email: EMAIL, password: "abcd1234" })).toEqual({
      outcome: "FAILED",
    });
  });

  it("応答が想定と違えば、作られたユーザーを取り消して、失敗にする", async () => {
    for (const bad of [
      okResponse({ user: { email: "other@example.test" } }), // 別のメール
      okResponse({ user: { email_confirmed_at: "2026-01-01T00:00:00Z" } }), // すでに確認済み
      okResponse({ properties: { verification_type: "invite" } }), // 種類が違う
      okResponse({ properties: { hashed_token: "bad token!" } }), // トークンの形式が違う
    ]) {
      mocks.deleteUser.mockClear();
      mocks.generateLink.mockResolvedValueOnce(bad);
      expect(await createUnconfirmedClubJoinAuthUser({ email: EMAIL, password: "abcd1234" })).toEqual({
        outcome: "FAILED",
      });
    }
  });
});

describe("確認前のAuthユーザーの取り消し", () => { // 安全条件
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteUser.mockResolvedValue({ error: null });
  });

  /**
   * getUserByIdの応答を設定する。
   * @param user ユーザーの項目。
   */
  function setUser(user: object | null): void {
    mocks.getUserById.mockResolvedValue({ data: { user }, error: null });
  }

  it("id・メールが一致し、未確認・未ログインなら、削除する", async () => {
    setUser({ id: AUTH_ID, email: EMAIL, email_confirmed_at: null, last_sign_in_at: null });
    expect(await deleteUnconfirmedClubJoinAuthUser({ authUserId: AUTH_ID, email: EMAIL })).toBe(true);
    expect(mocks.deleteUser).toHaveBeenCalledWith(AUTH_ID);
  });

  it("確認済み・ログイン済み・メール不一致・不在なら、削除しない", async () => {
    for (const user of [
      { id: AUTH_ID, email: EMAIL, email_confirmed_at: "2026-01-01T00:00:00Z", last_sign_in_at: null },
      { id: AUTH_ID, email: EMAIL, email_confirmed_at: null, last_sign_in_at: "2026-01-01T00:00:00Z" },
      { id: AUTH_ID, email: "other@example.test", email_confirmed_at: null, last_sign_in_at: null },
      null,
    ]) {
      setUser(user);
      expect(await deleteUnconfirmedClubJoinAuthUser({ authUserId: AUTH_ID, email: EMAIL })).toBe(false);
    }

    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("idの形式が不正なら、Authに問い合わせない", async () => {
    expect(await deleteUnconfirmedClubJoinAuthUser({ authUserId: "not-a-uuid", email: EMAIL })).toBe(false);
    expect(mocks.getUserById).not.toHaveBeenCalled();
  });
});
