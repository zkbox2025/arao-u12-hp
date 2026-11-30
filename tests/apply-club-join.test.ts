// tests/apply-club-join.test.ts
// 参加リンクからの申請の受付(リンク検証・回数制限・既存メール・Auth作成・申請作成・確認メール・後始末)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  findLink: vi.fn(), // 使える参加リンクの検索
  createRequest: vi.fn(), // 申請の作成
  cancelRequest: vi.fn(), // 確認前の申請の取り消し
  findAuthUser: vi.fn(), // 既存Authユーザーの検索
  createAuthUser: vi.fn(), // 確認前のAuthユーザーの作成
  deleteAuthUser: vi.fn(), // 確認前のAuthユーザーの取り消し
  rateLimit: vi.fn(), // 回数制限
  sendConfirmation: vi.fn(), // 確認メールの送信
  sendExisting: vi.fn(), // 登録済みの案内メールの送信
  clubFindUnique: vi.fn(), // クラブの取得
})); // モックをまとめて作る関数

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("@/src/infrastructure/prisma/client", () => ({
  prisma: { club: { findUnique: mocks.clubFindUnique } },
}));
vi.mock("@/src/infrastructure/prisma/repositories/club-join-repository", () => ({
  findUsableClubJoinLinkByTokenHash: mocks.findLink,
  createClubJoinRequest: mocks.createRequest,
  cancelClubJoinRequestBeforeConfirmation: mocks.cancelRequest,
}));
vi.mock("@/src/infrastructure/prisma/repositories/club-invitation-repository", () => ({
  findClubInvitationAuthUserByEmail: mocks.findAuthUser,
}));
vi.mock("@/src/infrastructure/supabase/club-join-auth", () => ({
  createUnconfirmedClubJoinAuthUser: mocks.createAuthUser,
  deleteUnconfirmedClubJoinAuthUser: mocks.deleteAuthUser,
}));
vi.mock("@/lib/security/club-join-rate-limit", () => ({
  checkAndRecordClubJoinRateLimit: mocks.rateLimit,
}));
vi.mock("@/lib/mail/club-join-mail", () => ({
  sendClubJoinConfirmationEmail: mocks.sendConfirmation,
  sendClubJoinAlreadyRegisteredEmail: mocks.sendExisting,
}));

import {
  applyClubJoin, // 申請を受け付ける関数
  type ApplyClubJoinInput, // 申請の入力の型
} from "@/src/application/club/join/apply-club-join";

const CLUB_ID = "11111111-1111-4111-8111-111111111111";
const LINK_ID = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";
const AUTH_ID = "44444444-4444-4444-8444-444444444444";
const TOKEN_HASH = "a".repeat(64);
const input: ApplyClubJoinInput = {
  clubSlug: "club-a",
  tokenHash: TOKEN_HASH,
  name: "山田 花子",
  email: "parent@example.test",
  password: "abcd1234",
  ip: "203.0.113.1",
  userAgent: "test",
}; // 試験の入力

describe("参加リンクからの申請の受付", () => { // 正常系・異常系・後始末
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_BASE_URL", "");
    mocks.findLink.mockResolvedValue({
      id: LINK_ID,
      clubId: CLUB_ID,
      clubSlug: "club-a",
      clubName: "ARAO U-12",
      planType: "STANDARD",
      expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    });
    mocks.clubFindUnique.mockResolvedValue({ appBaseUrl: "https://app.example.test", timezone: "Asia/Tokyo" });
    mocks.rateLimit.mockResolvedValue({ allowed: true });
    mocks.findAuthUser.mockResolvedValue(null);
    mocks.createAuthUser.mockResolvedValue({
      outcome: "CREATED",
      authUserId: AUTH_ID,
      confirmationTokenHash: "tokenhash_abcdefghijklmnop",
    });
    mocks.createRequest.mockResolvedValue({
      outcome: "CREATED",
      request: { id: REQUEST_ID, confirmationExpiresAt: new Date("2026-12-02T00:00:00.000Z") },
    });
    mocks.sendConfirmation.mockResolvedValue({ outcome: "ACCEPTED" });
    mocks.sendExisting.mockResolvedValue({ outcome: "ACCEPTED" });
    mocks.deleteAuthUser.mockResolvedValue(true);
    mocks.cancelRequest.mockResolvedValue(true);
  });

  it("正常:Authユーザー・申請を作り、確認メールを送る", async () => {
    expect(await applyClubJoin(input)).toEqual({ outcome: "ACCEPTED" });

    expect(mocks.createAuthUser).toHaveBeenCalledWith({ email: input.email, password: input.password });
    expect(mocks.createRequest).toHaveBeenCalledWith({
      linkId: LINK_ID,
      clubId: CLUB_ID,
      authUserId: AUTH_ID,
      email: input.email,
      name: input.name,
    });
    const mail = mocks.sendConfirmation.mock.calls[0]?.[0];
    expect(mail.requestId).toBe(REQUEST_ID);
    expect(new URL(mail.confirmationUrl).origin).toBe("https://app.example.test");
    expect(new URL(mail.confirmationUrl).pathname).toBe("/club-join/confirm");
    expect(mocks.sendExisting).not.toHaveBeenCalled();
    expect(mocks.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("リンクが使えない・別のクラブ・アプリ非対応のプランなら、何も作らない", async () => {
    mocks.findLink.mockResolvedValueOnce(null);
    expect(await applyClubJoin(input)).toEqual({ outcome: "LINK_UNAVAILABLE" });

    mocks.findLink.mockResolvedValueOnce({ ...(await mocks.findLink()), clubSlug: "other" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "LINK_UNAVAILABLE" });

    mocks.findLink.mockResolvedValueOnce({ ...(await mocks.findLink()), planType: "STARTER" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "LINK_UNAVAILABLE" });

    expect(mocks.rateLimit).not.toHaveBeenCalled();
    expect(mocks.createAuthUser).not.toHaveBeenCalled();
  });

  it("URLの設定がなければ、何も作らない(回数制限にも数えない)", async () => {
    mocks.clubFindUnique.mockResolvedValue({ appBaseUrl: null, timezone: "Asia/Tokyo" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "FAILED" });
    expect(mocks.rateLimit).not.toHaveBeenCalled();
    expect(mocks.createAuthUser).not.toHaveBeenCalled();
  });

  it("回数制限に達したら、何も作らない", async () => {
    mocks.rateLimit.mockResolvedValue({ allowed: false });
    expect(await applyClubJoin(input)).toEqual({ outcome: "RATE_LIMITED" });
    expect(mocks.findAuthUser).not.toHaveBeenCalled();
    expect(mocks.createAuthUser).not.toHaveBeenCalled();
  });

  it("既存のメール:新規と同じ結果にし、登録済みの案内メールだけを送る(Authに触れない)", async () => {
    mocks.findAuthUser.mockResolvedValue({ id: AUTH_ID, email: input.email, isEmailConfirmed: true });
    expect(await applyClubJoin(input)).toEqual({ outcome: "ACCEPTED" });
    expect(mocks.sendExisting).toHaveBeenCalledWith({ clubName: "ARAO U-12", email: input.email });
    expect(mocks.createAuthUser).not.toHaveBeenCalled();
    expect(mocks.createRequest).not.toHaveBeenCalled();
    expect(mocks.sendConfirmation).not.toHaveBeenCalled();
  });

  it("既存のメール:案内メールの送信に失敗しても、同じ結果にする", async () => {
    mocks.findAuthUser.mockResolvedValue({ id: AUTH_ID, email: input.email, isEmailConfirmed: false });
    mocks.sendExisting.mockRejectedValue(new Error("boom"));
    expect(await applyClubJoin(input)).toEqual({ outcome: "ACCEPTED" });
  });

  it("同時に作られた場合(EMAIL_EXISTS)も、既存と同じ扱いにする", async () => {
    mocks.createAuthUser.mockResolvedValue({ outcome: "EMAIL_EXISTS" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "ACCEPTED" });
    expect(mocks.sendExisting).toHaveBeenCalledTimes(1);
    expect(mocks.createRequest).not.toHaveBeenCalled();
  });

  it("パスワードが弱い・Authの失敗は、申請を作らない", async () => {
    mocks.createAuthUser.mockResolvedValueOnce({ outcome: "WEAK_PASSWORD" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "WEAK_PASSWORD" });
    mocks.createAuthUser.mockResolvedValueOnce({ outcome: "FAILED" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "FAILED" });
    expect(mocks.createRequest).not.toHaveBeenCalled();
  });

  it("申請を作れなければ、作ったAuthユーザーを取り消し、メールを送らない", async () => {
    for (const [outcome, expected] of [
      ["LIMIT_REACHED", "LIMIT_REACHED"],
      ["LINK_NOT_USABLE", "LINK_UNAVAILABLE"],
      ["DUPLICATE_OPEN_REQUEST", "FAILED"],
    ] as const) {
      mocks.deleteAuthUser.mockClear();
      mocks.createRequest.mockResolvedValueOnce({ outcome });
      expect(await applyClubJoin(input)).toEqual({ outcome: expected });
      expect(mocks.deleteAuthUser).toHaveBeenCalledWith({ authUserId: AUTH_ID, email: input.email });
    }

    mocks.deleteAuthUser.mockClear();
    mocks.createRequest.mockRejectedValueOnce(new Error("db down"));
    expect(await applyClubJoin(input)).toEqual({ outcome: "FAILED" });
    expect(mocks.deleteAuthUser).toHaveBeenCalledTimes(1);
    expect(mocks.sendConfirmation).not.toHaveBeenCalled();
  });

  it("確認メールが明確に拒否されたら、申請とAuthユーザーを取り消し、失敗にする", async () => {
    mocks.sendConfirmation.mockResolvedValue({ outcome: "REJECTED" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "FAILED" });
    expect(mocks.cancelRequest).toHaveBeenCalledWith({
      requestId: REQUEST_ID,
      clubId: CLUB_ID,
      authUserId: AUTH_ID,
    });
    expect(mocks.deleteAuthUser).toHaveBeenCalledTimes(1);
  });

  it("確認メールの結果が不明なら、成功として扱い、取り消さない(配送済みの可能性)", async () => {
    mocks.sendConfirmation.mockResolvedValue({ outcome: "UNKNOWN" });
    expect(await applyClubJoin(input)).toEqual({ outcome: "ACCEPTED" });
    expect(mocks.cancelRequest).not.toHaveBeenCalled();
    expect(mocks.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("結果に、メール・名前・パスワード・IDを含めない", async () => {
    const results = [await applyClubJoin(input)];
    mocks.createRequest.mockResolvedValueOnce({ outcome: "LIMIT_REACHED" });
    results.push(await applyClubJoin(input));
    const text = JSON.stringify(results);
    for (const secret of [input.email, input.name, input.password, AUTH_ID]) {
      expect(text).not.toContain(secret);
    }
  });
});
