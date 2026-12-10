// tests/club-join-apply-action.test.ts
// 参加リンクからの申請のServer Action(Cookie・requestId・入力検証・結果の変換・固定メッセージ)の単体テスト。

import { beforeEach, describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

const mocks = vi.hoisted(() => ({
  cookieValue: undefined as string | undefined, // Cookieの値
  applyClubJoin: vi.fn(), // 申請の受付
  parseContext: vi.fn(), // 背景データの復元
})); // モックをまとめて作る関数

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (mocks.cookieValue === undefined ? undefined : { value: mocks.cookieValue }),
  }),
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => undefined }));
vi.mock("@/lib/security/request", () => ({
  getRequestMeta: async () => ({ ip: "203.0.113.1", userAgent: "test" }),
}));
vi.mock("@/src/application/club/join/apply-club-join", () => ({
  applyClubJoin: mocks.applyClubJoin,
}));
vi.mock("@/src/infrastructure/security/club-join-context", () => ({
  CLUB_JOIN_CONTEXT_COOKIE_NAME: "club-join-context",
  parseClubJoinContext: mocks.parseContext,
}));

import { applyClubJoinAction } from "@/app/(club-app)/club-join/actions"; // 申請のServer Action
import type { ClubJoinApplyActionState } from "@/domain/club/join/join-apply-form"; // 結果の型

const REQUEST_ID = "44444444-4444-4444-8444-444444444444";
const context = { clubSlug: "club-a", tokenHash: "a".repeat(64), contextId: REQUEST_ID, expiresAt: 1 }; // 背景データの例

/**
 * 直前の状態を作る。
 * @returns 初期状態。
 */
function previousState(): ClubJoinApplyActionState {
  return {
    status: "idle",
    values: { name: "", email: "", agreed: false },
    fieldErrors: {},
    formError: null,
    requestId: REQUEST_ID,
  };
}

/**
 * フォームを作る。
 * @param overrides 上書きする項目。
 * @returns FormData。
 */
function form(overrides: Record<string, string> = {}): FormData {
  const formData = new FormData(); // フォームの標準の型
  const base = {
    requestId: REQUEST_ID,
    name: "山田 花子",
    email: "Parent@Example.test",
    password: "abcd1234",
    agreed: "on", // 【追加】規約への同意(チェック済み)
    ...overrides,
  };

  for (const [key, value] of Object.entries(base)) {
    formData.set(key, value);
  }

  return formData;
}

describe("参加リンクの申請Action", () => { // 結果の変換
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookieValue = "cookie-value";
    mocks.parseContext.mockReturnValue(context);
    mocks.applyClubJoin.mockResolvedValue({ outcome: "ACCEPTED" });
  });

  it("成功:正規化した値をApplicationへ渡し、入力を画面に残さない", async () => {
    const state = await applyClubJoinAction(previousState(), form());
    expect(mocks.applyClubJoin).toHaveBeenCalledWith({
      clubSlug: "club-a",
      tokenHash: "a".repeat(64),
      name: "山田 花子",
      email: "parent@example.test",
      password: "abcd1234",
      ip: "203.0.113.1",
      userAgent: "test",
    });
    expect(state.status).toBe("success");
    expect(state.data).toEqual({ done: true });
    expect(state.values).toEqual({ name: "", email: "", agreed: false });
    expect(JSON.stringify(state)).not.toContain("abcd1234");
  });

  it("requestIdが一致しなければ、何もしない", async () => {
    const state = await applyClubJoinAction(
      previousState(),
      form({ requestId: "55555555-5555-4555-8555-555555555555" }),
    );
    expect(state.status).toBe("error");
    expect(mocks.applyClubJoin).not.toHaveBeenCalled();
  });

  it("Cookie(背景データ)がなければ、リンクの案内にする", async () => {
    mocks.parseContext.mockReturnValue(null);
    const state = await applyClubJoinAction(previousState(), form());
    expect(state.formError).toContain("参加リンクを確認できません");
    expect(mocks.applyClubJoin).not.toHaveBeenCalled();
  });

  it("規約に同意していない申請は、受け付けない", async () => { // 【追加】
    const formData = form();
    formData.delete("agreed"); // チェック欄を回避した送信
    const state = await applyClubJoinAction(previousState(), formData);
    expect(state.status).toBe("error");
    expect(state.fieldErrors.agreed).toBeDefined();
    expect(mocks.applyClubJoin).not.toHaveBeenCalled();
  });

  it("入力が不正なら、項目のエラーを返し、パスワードを戻さない", async () => {
    const state = await applyClubJoinAction(previousState(), form({ password: "short" }));
    expect(state.status).toBe("error");
    expect(state.fieldErrors.password).toBeDefined();
    expect(state.values).toEqual({ name: "山田 花子", email: "Parent@Example.test", agreed: true });
    expect(JSON.stringify(state)).not.toContain("short");
    expect(mocks.applyClubJoin).not.toHaveBeenCalled();
  });

  it("各結果を、固定メッセージに変える", async () => {
    const cases = [
      ["LINK_UNAVAILABLE", "参加リンクを確認できません"],
      ["RATE_LIMITED", "集中しています"],
      ["LIMIT_REACHED", "上限"],
      ["FAILED", "受け付けられませんでした"],
    ] as const;

    for (const [outcome, text] of cases) {
      mocks.applyClubJoin.mockResolvedValueOnce({ outcome });
      const state = await applyClubJoinAction(previousState(), form());
      expect(state.status).toBe("error");
      expect(state.formError).toContain(text);
    }

    mocks.applyClubJoin.mockResolvedValueOnce({ outcome: "WEAK_PASSWORD" });
    const weak = await applyClubJoinAction(previousState(), form());
    expect(weak.fieldErrors.password).toBeDefined();
  });

  it("予期しない例外は、固定メッセージにし、内容を出さない", async () => {
    mocks.applyClubJoin.mockRejectedValue(new Error("secret postgres://user:pw@host"));
    const state = await applyClubJoinAction(previousState(), form());
    expect(state.status).toBe("error");
    expect(JSON.stringify(state)).not.toContain("secret");
    expect(JSON.stringify(state)).not.toContain("postgres://");
  });
});
