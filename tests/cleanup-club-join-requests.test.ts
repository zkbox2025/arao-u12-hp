// tests/cleanup-club-join-requests.test.ts
// 参加申請の期限切れの整理(Cron)の単体テスト。Authユーザーは、条件を満たす場合だけ削除する。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  expire: vi.fn(), // 期限切れの申請をEXPIREDにするRepository
  deletable: vi.fn(), // DB側の削除条件の判定
  deleteAuth: vi.fn(), // Authユーザーの削除
})); // モックをまとめて作る関数

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("@/src/infrastructure/prisma/repositories/club-join-repository", () => ({
  expireClubJoinRequests: mocks.expire,
  isClubJoinAuthUserDeletable: mocks.deletable,
}));
vi.mock("@/src/infrastructure/supabase/club-join-auth", () => ({
  deleteUnconfirmedClubJoinAuthUser: mocks.deleteAuth,
}));

import { cleanupClubJoinRequests } from "@/src/application/club/join/cleanup-club-join-requests"; // 整理の関数

const a = "11111111-1111-4111-8111-111111111111"; // 試験用のAuthユーザーid
const b = "22222222-2222-4222-8222-222222222222"; // 試験用のAuthユーザーid

describe("参加申請の期限切れの整理", () => { // 件数だけを返し、条件を満たすAuthだけを削除する
  beforeEach(() => { // 各試験の前にモックを戻す
    for (const mock of Object.values(mocks)) {
      mock.mockReset();
    }
  });

  it("DB・Authの両方の条件を満たす候補だけを削除し、件数を返す", async () => {
    mocks.expire.mockResolvedValue({
      expiredAwaitingApprovalCount: 2,
      unconfirmedRequests: [
        { authUserId: a, email: "a@example.test" },
        { authUserId: b, email: "b@example.test" },
      ],
    });
    mocks.deletable.mockImplementation(async (id: string) => id === a);
    mocks.deleteAuth.mockResolvedValue(true);

    await expect(cleanupClubJoinRequests()).resolves.toEqual({
      expiredAwaitingApprovalCount: 2,
      expiredUnconfirmedCount: 2,
      deletedAuthUserCount: 1,
      keptAuthUserCount: 1,
    });
    expect(mocks.deleteAuth).toHaveBeenCalledTimes(1);
    expect(mocks.deleteAuth).toHaveBeenCalledWith({ authUserId: a, email: "a@example.test" });
  });

  it("Auth側が削除を拒否した・例外になった候補は、残し、他の候補を止めない", async () => {
    mocks.expire.mockResolvedValue({
      expiredAwaitingApprovalCount: 0,
      unconfirmedRequests: [
        { authUserId: a, email: "a@example.test" },
        { authUserId: b, email: "b@example.test" },
      ],
    });
    mocks.deletable.mockResolvedValue(true);
    mocks.deleteAuth.mockRejectedValueOnce(new Error("secret detail")).mockResolvedValueOnce(true);

    await expect(cleanupClubJoinRequests()).resolves.toMatchObject({
      deletedAuthUserCount: 1,
      keptAuthUserCount: 1,
    });
  });

  it("同じAuthユーザーの候補が複数あっても、削除は1回だけ試す", async () => {
    mocks.expire.mockResolvedValue({
      expiredAwaitingApprovalCount: 0,
      unconfirmedRequests: [
        { authUserId: a, email: "a@example.test" },
        { authUserId: a, email: "a@example.test" },
      ],
    });
    mocks.deletable.mockResolvedValue(true);
    mocks.deleteAuth.mockResolvedValue(true);

    await cleanupClubJoinRequests();
    expect(mocks.deleteAuth).toHaveBeenCalledTimes(1);
  });

  it("結果に、メール・IDは含めない", async () => {
    mocks.expire.mockResolvedValue({
      expiredAwaitingApprovalCount: 0,
      unconfirmedRequests: [{ authUserId: a, email: "a@example.test" }],
    });
    mocks.deletable.mockResolvedValue(false);

    const text = JSON.stringify(await cleanupClubJoinRequests()); // 結果を文字列にする標準の関数
    expect(text).not.toContain("example.test");
    expect(text).not.toContain(a);
  });
});
