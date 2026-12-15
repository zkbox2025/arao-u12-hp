// lib/mail/club-join-mail.test.ts
// 参加リンクのメール本文(確認メール・登録済みの案内)の単体テスト。

import { describe, expect, it, vi } from "vitest"; // テストの枠組み(説明・検証・モック)

vi.mock("server-only", () => ({})); // server-onlyを無効にする
vi.mock("./resend", () => ({
  buildMailFrom: (name: string) => `${name} <noreply@example.test>`,
  resend: { emails: { send: vi.fn() } },
})); // Resendのモック(実際の送信はしない)

import {
  buildClubJoinAlreadyRegisteredEmail, // 登録済みの案内の本文を作る関数
  buildClubJoinApprovedEmail, // 【追加】登録完了(承認)のメールの本文を作る関数
  buildClubJoinConfirmationEmail, // 確認メールの本文を作る関数
} from "./club-join-mail";

const input = {
  email: " Parent@Example.TEST ",
  name: "山田 <b>花子</b>",
  clubName: "ARAO U-12",
  confirmationUrl: "https://app.example.test/club-join/confirm?token_hash=abc_DEF-123456789012",
  confirmationExpiresAt: new Date("2026-12-02T03:00:00.000Z"),
  timeZone: "Asia/Tokyo",
}; // 試験の入力

describe("確認メールの本文", () => { // 宛先・リンク・エスケープ
  it("正規化した宛先と、リンクと、期限を含む", () => {
    const email = buildClubJoinConfirmationEmail(input);
    expect(email.to).toBe("parent@example.test");
    expect(email.subject).toBe("【ARAO U-12】メールアドレスの確認");
    expect(email.text).toContain(input.confirmationUrl);
    expect(email.text).toContain("確認の期限");
    expect(email.text).toContain("1時間以内"); // 【追加】テキスト本文の期限の案内 / 部分一致の検証関数
    expect(email.html).toContain("1時間以内"); // 【追加】HTML本文の期限の案内 / 部分一致の検証関数
    expect(email.html).toContain(`href="${input.confirmationUrl}"`);
  });

  it("HTMLでは、名前の特殊文字を、エスケープする", () => {
    const email = buildClubJoinConfirmationEmail(input);
    expect(email.html).not.toContain("<b>");
    expect(email.html).toContain("&lt;b&gt;");
  });

  it("危険なURLは、拒否する", () => {
    for (const confirmationUrl of ["javascript:alert(1)", "https://user:pw@app.example.test/x", "not a url"]) {
      expect(() => buildClubJoinConfirmationEmail({ ...input, confirmationUrl })).toThrow();
    }
  });
});

describe("登録済みの案内メールの本文", () => { // リンクを含まない
  it("招待の依頼を案内し、リンクは含まない", () => {
    const email = buildClubJoinAlreadyRegisteredEmail({ email: "A@Example.test", clubName: "ARAO U-12" });
    expect(email.to).toBe("a@example.test");
    expect(email.text).toContain("招待を依頼");
    expect(email.text).not.toMatch(/https?:\/\//u);
  });
});

describe("【追加】登録完了(承認)のメールの本文", () => { // 宛先・ログインのリンク・エスケープ
  const approved = {
    email: " Parent@Example.TEST ",
    name: "山田 <b>花子</b>",
    clubName: "ARAO U-12",
    loginUrl: "https://app.example.test/club-login",
  }; // 試験の入力

  it("正規化した宛先と、ログインのリンクを含む", () => {
    const email = buildClubJoinApprovedEmail(approved);
    expect(email.to).toBe("parent@example.test");
    expect(email.subject).toBe("【ARAO U-12】参加が承認されました");
    expect(email.text).toContain(approved.loginUrl);
    expect(email.html).toContain(`href="${approved.loginUrl}"`);
  });

  it("HTMLでは、名前の特殊文字を、エスケープする。危険なURLは、拒否する", () => {
    expect(buildClubJoinApprovedEmail(approved).html).not.toContain("<b>");
    expect(() => buildClubJoinApprovedEmail({ ...approved, loginUrl: "javascript:alert(1)" })).toThrow();
  });
});
