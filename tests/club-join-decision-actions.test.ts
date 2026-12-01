// tests/club-join-decision-actions.test.ts
// 参加申請の承認・却下のServer Action(OWNER認可・requestId・クラブの絞り込み・固定メッセージ)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  requireOwner: vi.fn(), // OWNERの認可
  approve: vi.fn(), // 承認と通知
  reject: vi.fn(), // 却下のRepository
  revalidate: vi.fn(), // 再検証
})); // モックをまとめて作る関数

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND"); // 404は、例外で処理を止める
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_NOT_FOUND") {
      throw error; // 画面遷移の例外は、そのまま通す
    }
  },
}));
vi.mock("@/app/(club-app)/club/club-app-authorization", () => ({
  requireClubAppOwnerAccess: mocks.requireOwner,
}));
vi.mock("@/app/(club-app)/club/revalidate-club-paths", () => ({
  revalidateClubMemberPaths: mocks.revalidate,
}));
vi.mock("@/src/application/club/join/approve-club-join-request", () => ({
  approveClubJoinRequestWithNotice: mocks.approve,
}));
vi.mock("@/src/infrastructure/prisma/repositories/club-join-repository", () => ({
  rejectClubJoinRequest: mocks.reject,
}));

import {
  approveClubJoinRequestAction, // 承認のServer Action
  rejectClubJoinRequestAction, // 却下のServer Action
  type ClubJoinDecisionActionState, // 承認・却下の状態の型
} from "@/app/(club-app)/club/[clubSlug]/admin/members/join-request-actions";

const REQUEST_ID = "44444444-4444-4444-8444-444444444444";
const JOIN_REQUEST_ID = "55555555-5555-4555-8555-555555555555";
const access = { club: { id: "club-1", slug: "club-a" }, membership: { id: "owner-1" } }; // 認可の結果の例

/**
 * 直前の状態を作る。
 * @returns 初期状態。
 */
function previousState(): ClubJoinDecisionActionState {
  return { status: "idle", values: {}, fieldErrors: {}, formError: null, requestId: REQUEST_ID };
}

/**
 * フォームを作る。
 * @param joinRequestId 申請のid。
 * @param requestId 送るrequestId。
 * @returns FormData。
 */
function form(joinRequestId: string = JOIN_REQUEST_ID, requestId: string = REQUEST_ID): FormData {
  const data = new FormData(); // フォームを作る標準のクラス
  data.set("requestId", requestId);
  data.set("joinRequestId", joinRequestId);
  return data;
}

describe("参加申請の承認・却下のAction", () => { // 認可・入力・結果
  beforeEach(() => { // 各試験の前にモックを戻す
    for (const mock of Object.values(mocks)) {
      mock.mockReset();
    }

    mocks.requireOwner.mockResolvedValue(access);
    mocks.approve.mockResolvedValue({ outcome: "APPROVED", notice: "ACCEPTED" });
    mocks.reject.mockResolvedValue({ outcome: "REJECTED" });
  });

  it("承認は、サーバーで認可したクラブ・OWNERで、行う(クライアントのclubIdは、使わない)", async () => {
    const state = await approveClubJoinRequestAction("club-a", previousState(), form());
    expect(mocks.requireOwner).toHaveBeenCalledWith("club-a");
    expect(mocks.approve).toHaveBeenCalledWith({
      clubId: "club-1",
      actorMembershipId: "owner-1",
      requestId: JOIN_REQUEST_ID,
    });
    expect(state).toMatchObject({ status: "success", data: { decision: "APPROVED", noticeFailed: false } });
    expect(mocks.revalidate).toHaveBeenCalledWith("club-a");
  });

  it("承認で、登録完了メールを送れなければ、そのことを返す", async () => {
    mocks.approve.mockResolvedValue({ outcome: "APPROVED", notice: "FAILED" });
    const state = await approveClubJoinRequestAction("club-a", previousState(), form());
    expect(state.data).toEqual({ decision: "APPROVED", noticeFailed: true });
  });

  it("requestIdの不一致・申請idの不正は、何も処理しない", async () => {
    for (const data of [form(JOIN_REQUEST_ID, "66666666-6666-4666-8666-666666666666"), form("not-a-uuid")]) {
      const state = await approveClubJoinRequestAction("club-a", previousState(), data);
      expect(state.status).toBe("error");
    }

    expect(mocks.approve).not.toHaveBeenCalled();
    expect((await rejectClubJoinRequestAction("club-a", previousState(), form("x"))).status).toBe("error");
    expect(mocks.reject).not.toHaveBeenCalled();
  });

  it("OWNERでなければ、認可で止まり、処理しない", async () => {
    mocks.requireOwner.mockRejectedValue(new Error("NEXT_NOT_FOUND"));
    await expect(approveClubJoinRequestAction("club-a", previousState(), form())).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(rejectClubJoinRequestAction("club-a", previousState(), form())).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.approve).not.toHaveBeenCalled();
    expect(mocks.reject).not.toHaveBeenCalled();
  });

  it("承認できなかった理由は、固定メッセージにする", async () => {
    const cases: [string, string][] = [
      ["NOT_AVAILABLE", "すでに処理"],
      ["AUTH_NOT_VERIFIED", "確認できません"],
      ["IDENTITY_CONFLICT", "別のアカウント"],
      ["ALREADY_MEMBER", "すでに"],
    ];

    for (const [outcome, text] of cases) {
      mocks.approve.mockResolvedValueOnce({ outcome });
      const state = await approveClubJoinRequestAction("club-a", previousState(), form());
      expect(state.status).toBe("error");
      expect(state.formError).toContain(text);
    }
  });

  it("予期しないエラーは、生の内容を出さない", async () => {
    mocks.approve.mockRejectedValueOnce(new Error("secret detail"));
    const state = await approveClubJoinRequestAction("club-a", previousState(), form());
    expect(state.formError).toContain("処理を完了できませんでした");
    expect(JSON.stringify(state)).not.toContain("secret");
  });

  it("却下は、サーバーで認可したクラブ・OWNERで、行う。処理済みなら、固定メッセージ", async () => {
    const state = await rejectClubJoinRequestAction("club-a", previousState(), form());
    expect(mocks.reject).toHaveBeenCalledWith({
      clubId: "club-1",
      actorMembershipId: "owner-1",
      requestId: JOIN_REQUEST_ID,
    });
    expect(state).toMatchObject({ status: "success", data: { decision: "REJECTED" } });

    mocks.reject.mockResolvedValueOnce({ outcome: "NOT_AVAILABLE" });
    const second = await rejectClubJoinRequestAction("club-a", previousState(), form());
    expect(second.status).toBe("error");
  });
});
