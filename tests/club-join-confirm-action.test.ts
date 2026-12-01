// tests/club-join-confirm-action.test.ts
// 確認メールのボタンのServer Action(Cookie・requestId・結果の変換・移動・固定メッセージ)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  cookieValue: undefined as string | undefined, // Cookieの値
  deleteCookie: vi.fn(), // Cookieの削除
  confirm: vi.fn(), // 確認の処理
  parseContext: vi.fn(), // 背景データの復元
  redirect: vi.fn(), // 画面の移動
})); // モックをまとめて作る関数

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (mocks.cookieValue === undefined ? undefined : { value: mocks.cookieValue }),
    delete: mocks.deleteCookie,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") {
      throw error; // 画面移動の例外は、そのまま通す
    }
  },
}));
vi.mock("@/src/application/club/join/confirm-club-join", () => ({
  confirmClubJoin: mocks.confirm,
}));
vi.mock("@/src/infrastructure/security/club-join-confirm-context", () => ({
  CLUB_JOIN_CONFIRM_COOKIE_NAME: "club-join-confirm-context",
  parseClubJoinConfirmContext: mocks.parseContext,
}));

import { confirmClubJoinAction, type ClubJoinConfirmActionState } from "@/app/(club-app)/club-join/confirm/actions"; // 確認のServer Actionと状態の型

const REQUEST_ID = "44444444-4444-4444-8444-444444444444";

/**
 * 直前の状態を作る。
 * @returns 初期状態。
 */
function previousState(): ClubJoinConfirmActionState {
  return { status: "idle", values: {}, fieldErrors: {}, formError: null, requestId: REQUEST_ID };
}

/**
 * フォームを作る。
 * @param requestId 送るrequestId。
 * @returns FormData。
 */
function form(requestId: string = REQUEST_ID): FormData {
  const data = new FormData(); // フォームを作る標準のクラス
  data.set("requestId", requestId);
  return data;
}

describe("確認メールのボタンのAction", () => { // 入力・結果の扱い
  beforeEach(() => { // 各試験の前にモックを戻す
    mocks.cookieValue = "cookie";
    mocks.deleteCookie.mockReset();
    mocks.confirm.mockReset();
    mocks.parseContext.mockReset();
    mocks.redirect.mockReset();
    mocks.parseContext.mockReturnValue({ tokenHash: "hash-0123456789abcdef", contextId: REQUEST_ID, expiresAt: 1 });
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT"); // redirectは例外で処理を止める
    });
  });

  it("requestIdが違えば、何も処理しない", async () => {
    const state = await confirmClubJoinAction(previousState(), form("55555555-5555-4555-8555-555555555555"));
    expect(state.status).toBe("error");
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("Cookieがなければ、固定メッセージで断る", async () => {
    mocks.parseContext.mockReturnValue(null);
    const state = await confirmClubJoinAction(previousState(), form());
    expect(state.formError).toContain("確認リンクを使えません");
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("成功したら、Cookieを消して、状況ページへ移動する", async () => {
    mocks.confirm.mockResolvedValue({ outcome: "CONFIRMED" });
    await expect(confirmClubJoinAction(previousState(), form())).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.deleteCookie).toHaveBeenCalledWith("club-join-confirm-context");
    expect(mocks.redirect).toHaveBeenCalledWith("/club-join/status");
  });

  it("使用済みリンクでも、本人なら、状況ページへ移動する", async () => {
    mocks.confirm.mockResolvedValue({ outcome: "ALREADY_SIGNED_IN" });
    await expect(confirmClubJoinAction(previousState(), form())).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/club-join/status");
  });

  it("期限切れ・リンク不正・失敗は、固定メッセージにする(生のエラーを出さない)", async () => {
    mocks.confirm.mockResolvedValueOnce({ outcome: "EXPIRED" });
    expect((await confirmClubJoinAction(previousState(), form())).formError).toContain("期限");

    mocks.confirm.mockResolvedValueOnce({ outcome: "LINK_INVALID" });
    expect((await confirmClubJoinAction(previousState(), form())).formError).toContain("確認リンク");

    mocks.confirm.mockRejectedValueOnce(new Error("secret detail"));
    const failed = await confirmClubJoinAction(previousState(), form());
    expect(failed.formError).toContain("確認を完了できませんでした");
    expect(JSON.stringify(failed)).not.toContain("secret");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
