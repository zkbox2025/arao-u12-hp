// tests/add-to-home-screen.test.ts
// 「ホーム画面に追加」の案内の表示ルール・保存・保存不可時の挙動の単体テスト

import { describe, expect, it } from "vitest"; // テスト定義関数 / 期待値関数

import {
  buildAddToHomeScreenStorageKey, // 保存キーを作る関数
  readAddToHomeScreenStatus, // statusを読む関数
  readLastShownLoginKey, // 表示済みログインの印を読む関数
  shouldShowAddToHomeScreen, // 表示判定の関数
  writeAddToHomeScreenStatus, // statusを保存する関数
  writeLastShownLoginKey, // 表示済みログインの印を保存する関数
  type AddToHomeScreenStorage, // 保存先の型
} from "@/domain/club/account/add-to-home-screen";

/**
 * メモリ上の保存先を作る。
 * @returns 保存先と中身の参照
 */
function memoryStorage(): AddToHomeScreenStorage & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(); // 中身を持つMap型
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null, // 取得の代替関数
    setItem: (key: string, value: string) => { // 保存の代替関数
      data.set(key, value);
    },
  };
}

/** 読み書きのたびに例外を投げる保存先（保存領域が使えない状況）。 */
const brokenStorage: AddToHomeScreenStorage = {
  getItem: () => {
    throw new Error("unavailable"); // 例外を作るコンストラクター
  },
  setItem: () => {
    throw new Error("quota"); // 例外を作るコンストラクター
  },
};

describe("表示ルール", () => { // テストグループを定義する関数
  it("PENDINGで今回のログインで未表示なら表示する", () => { // テストケースを定義する関数
    expect(shouldShowAddToHomeScreen("PENDING", null, "login-1")).toBe(true); // 判定関数 / 期待値関数
  });

  it("今回のログインで表示済みなら、状態によらず再表示しない", () => { // テストケースを定義する関数
    expect(shouldShowAddToHomeScreen("PENDING", "login-1", "login-1")).toBe(false); // 判定関数 / 期待値関数
    expect(shouldShowAddToHomeScreen("DEFERRED", "login-1", "login-1")).toBe(false); // 判定関数 / 期待値関数
  });

  it("DEFERREDは次回のログイン(別のログインの印)で表示する", () => { // テストケースを定義する関数
    expect(shouldShowAddToHomeScreen("DEFERRED", "login-1", "login-2")).toBe(true); // 判定関数 / 期待値関数
  });

  it("DISMISSEDはどのログインでも表示しない", () => { // テストケースを定義する関数
    expect(shouldShowAddToHomeScreen("DISMISSED", null, "login-1")).toBe(false); // 判定関数 / 期待値関数
    expect(shouldShowAddToHomeScreen("DISMISSED", "login-1", "login-2")).toBe(false); // 判定関数 / 期待値関数
  });
});

describe("保存と読み出し", () => { // テストグループを定義する関数
  it("保存がなければPENDING", () => { // テストケースを定義する関数
    expect(readAddToHomeScreenStatus(memoryStorage(), "u1")).toBe("PENDING"); // 読み出し関数 / 期待値関数
  });

  it("DEFERREDを保存して読める。日時は付けない", () => { // テストケースを定義する関数
    const storage = memoryStorage(); // 保存先を作る関数
    expect(writeAddToHomeScreenStatus(storage, "u1", "DEFERRED")).toBe(true); // 保存関数 / 期待値関数
    expect(readAddToHomeScreenStatus(storage, "u1")).toBe("DEFERRED"); // 読み出し関数 / 期待値関数
    const raw = storage.data.get(buildAddToHomeScreenStorageKey("u1", "status")); // 保存値を取得するメソッド
    expect(raw).toBe('{"status":"DEFERRED"}'); // 期待値関数
  });

  it("DISMISSEDは記録用のdismissedAtを持つが、判定はstatusだけで行う", () => { // テストケースを定義する関数
    const storage = memoryStorage(); // 保存先を作る関数
    writeAddToHomeScreenStatus(storage, "u1", "DISMISSED", new Date("2026-12-03T00:00:00Z")); // 保存関数 / 日時のコンストラクター
    const raw = storage.data.get(buildAddToHomeScreenStorageKey("u1", "status")); // 保存値を取得するメソッド
    expect(raw).toContain('"dismissedAt":"2026-12-03T00:00:00.000Z"'); // 期待値関数
    expect(readAddToHomeScreenStatus(storage, "u1")).toBe("DISMISSED"); // 読み出し関数 / 期待値関数
  });

  it("利用者ごとに分け、別の利用者へ引き継がない", () => { // テストケースを定義する関数
    const storage = memoryStorage(); // 保存先を作る関数
    writeAddToHomeScreenStatus(storage, "u1", "DISMISSED"); // 保存関数
    expect(readAddToHomeScreenStatus(storage, "u2")).toBe("PENDING"); // 読み出し関数 / 期待値関数
    expect(readLastShownLoginKey(storage, "u2")).toBeNull(); // 読み出し関数 / 期待値関数
  });

  it("表示済みログインの印はstatusとは別に保存される", () => { // テストケースを定義する関数
    const storage = memoryStorage(); // 保存先を作る関数
    writeLastShownLoginKey(storage, "u1", "login-1"); // 保存関数
    expect(readLastShownLoginKey(storage, "u1")).toBe("login-1"); // 読み出し関数 / 期待値関数
    expect(readAddToHomeScreenStatus(storage, "u1")).toBe("PENDING"); // 読み出し関数 / 期待値関数
  });

  it("壊れた・想定外の保存値はPENDINGとして扱う", () => { // テストケースを定義する関数
    for (const raw of ["not-json", "null", '"DISMISSED"', '{"status":"OTHER"}', "{}", "[]"]) {
      const storage = memoryStorage(); // 保存先を作る関数
      storage.data.set(buildAddToHomeScreenStorageKey("u1", "status"), raw); // 不正値を入れるメソッド
      expect(readAddToHomeScreenStatus(storage, "u1")).toBe("PENDING"); // 読み出し関数 / 期待値関数
    }
  });

  it("保存領域が使えなくても例外を出さず、保存失敗をfalseで返す", () => { // テストケースを定義する関数
    expect(readAddToHomeScreenStatus(brokenStorage, "u1")).toBe("PENDING"); // 読み出し関数 / 期待値関数
    expect(readLastShownLoginKey(brokenStorage, "u1")).toBeNull(); // 読み出し関数 / 期待値関数
    expect(writeAddToHomeScreenStatus(brokenStorage, "u1", "DEFERRED")).toBe(false); // 保存関数 / 期待値関数
    expect(writeLastShownLoginKey(brokenStorage, "u1", "login-1")).toBe(false); // 保存関数 / 期待値関数
  });
});

describe("操作の流れ", () => { // テストグループを定義する関数
  it("あとで→同じログインでは出ず、次のログインで出る。非表示→以後出ない", () => { // テストケースを定義する関数
    const storage = memoryStorage(); // 保存先を作る関数
    const show = (login: string) => { // 表示判定と表示済みの記録をまとめる関数
      const shown = shouldShowAddToHomeScreen( // 表示判定関数
        readAddToHomeScreenStatus(storage, "u1"), // statusを読む関数
        readLastShownLoginKey(storage, "u1"), // 印を読む関数
        login,
      );
      if (shown) {
        writeLastShownLoginKey(storage, "u1", login); // 印を保存する関数
      }
      return shown;
    };
    expect(show("login-1")).toBe(true); // 初回は表示
    expect(show("login-1")).toBe(false); // 再読み込み・画面移動・別タブ
    writeAddToHomeScreenStatus(storage, "u1", "DEFERRED"); // 「あとで」
    expect(show("login-1")).toBe(false); // 同じログイン中は出ない
    expect(show("login-2")).toBe(true); // 次回ログインで表示
    writeAddToHomeScreenStatus(storage, "u1", "DISMISSED"); // 「追加済み・今後表示しない」
    expect(show("login-3")).toBe(false); // ログアウト後も出ない
  });
});
