// domain/club/join/join-apply-form.test.ts
// 参加リンクの申請フォームの入力検証の単体テスト。

import { describe, expect, it } from "vitest"; // テストの枠組み(説明・検証)

import {
  buildClubJoinApplyFormValues, // 画面に戻す値を取り出す関数
  CLUB_JOIN_PASSWORD_MAX_LENGTH, // パスワードの最大の長さの定数
  validateClubJoinApplyForm, // 申請フォームを検証する関数
} from "./join-apply-form";

const valid = { name: " 山田 花子 ", email: " Parent@Example.TEST ", password: "abcd1234" }; // 正しい入力の例

describe("申請フォームの検証", () => { // 名前・メール・パスワード
  it("正しい入力は、正規化して通す(パスワードは、そのまま)", () => {
    expect(validateClubJoinApplyForm(valid)).toEqual({
      success: true,
      data: { name: "山田 花子", email: "parent@example.test", password: "abcd1234" },
    });
  });

  it("名前が空なら、名前のエラーにする", () => {
    const result = validateClubJoinApplyForm({ ...valid, name: "   " });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.name).toBeDefined();
      expect(result.fieldErrors.email).toBeUndefined();
    }
  });

  it("メールが不正なら、メールのエラーにする", () => {
    const result = validateClubJoinApplyForm({ ...valid, email: "not-an-email" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.email).toBeDefined();
      expect(result.fieldErrors.name).toBeUndefined();
    }
  });

  it("パスワードの規則(8文字以上・英字と数字・上限)を守る", () => {
    for (const password of ["abc123", "abcdefgh", "12345678", "", "a1".repeat(CLUB_JOIN_PASSWORD_MAX_LENGTH)]) {
      const result = validateClubJoinApplyForm({ ...valid, password });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.fieldErrors.password).toBeDefined();
      }
    }
  });

  it("文字列でない値は、すべて失敗にする", () => {
    expect(validateClubJoinApplyForm({ name: 1, email: null, password: undefined }).success).toBe(false);
  });

  it("失敗の結果に、入力した値(パスワード・メール)を含めない", () => {
    const result = validateClubJoinApplyForm({ ...valid, password: "short1" });
    expect(JSON.stringify(result)).not.toContain("short1");
    expect(JSON.stringify(result)).not.toContain("parent@example");
  });
});

describe("画面に戻す値", () => { // パスワードは、戻さない
  it("名前とメールだけを取り出す", () => {
    const formData = new FormData(); // フォームの標準の型
    formData.set("name", "山田");
    formData.set("email", "a@example.test");
    formData.set("password", "secret1234");
    const values = buildClubJoinApplyFormValues(formData);
    expect(values).toEqual({ name: "山田", email: "a@example.test" });
    expect(JSON.stringify(values)).not.toContain("secret1234");
  });
});
