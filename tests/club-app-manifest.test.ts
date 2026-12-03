// tests/club-app-manifest.test.ts
// ホーム画面起動用manifestの内容・配信・既存HPへの非影響を確認する

import { existsSync, readFileSync } from "node:fs"; // ファイル存在確認 / ファイル読込の標準関数
import { describe, expect, it } from "vitest"; // テスト定義関数 / 期待値関数

import { GET } from "@/app/(club-app)/club-app.webmanifest/route"; // manifest配信のGETハンドラー
import {
  CLUB_APP_START_URL, // 起動URLの定数
  getClubAppManifest, // manifestを返す関数
} from "@/domain/club/account/club-app-manifest";

describe("クラブアプリのmanifest", () => { // テストグループを定義する関数
  it("起動URLは、トークン・確認コード・クエリを含まない通常の入口", () => { // テストケースを定義する関数
    const manifest = getClubAppManifest(); // manifestを返す関数
    expect(manifest.start_url).toBe("/club-login"); // 期待値関数
    expect(CLUB_APP_START_URL).toBe("/club-login"); // 期待値関数
    expect(manifest.start_url).not.toMatch(/[?#]|token|code/i); // 正規表現照合の期待値関数
    expect(manifest.id).toBe(manifest.start_url); // 期待値関数
  });

  it("名前・表示範囲・アイコンを持ち、アイコンが実在する", () => { // テストケースを定義する関数
    const manifest = getClubAppManifest(); // manifestを返す関数
    expect(manifest.display).toBe("standalone"); // 期待値関数
    expect(manifest.name).not.toBe(""); // 期待値関数
    expect(manifest.short_name.length).toBeLessThanOrEqual(12); // 期待値関数
    const sizes = manifest.icons.map((icon) => icon.sizes); // アイコンの大きさを集めるメソッド
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"])); // 期待値関数
    for (const icon of manifest.icons) { // 各アイコンを確認する
      expect(existsSync(`public${icon.src}`)).toBe(true); // 存在確認関数 / 期待値関数
    }
  });

  it("manifestはmanifest+jsonで配信され、Cookieなどを含まない", async () => { // テストケースを定義する関数
    const response = GET(); // GETハンドラー
    expect(response.headers.get("Content-Type")).toContain("application/manifest+json"); // ヘッダー取得メソッド / 期待値関数
    expect(await response.json()).toEqual(getClubAppManifest()); // JSON読出メソッド / 期待値関数
    expect(response.headers.get("Set-Cookie")).toBeNull(); // ヘッダー取得メソッド / 期待値関数
  });
});

describe("iOSのホーム画面アイコン", () => { // 【追加】テストグループを定義する関数
  it("iOSが固定で探すパスにも、HPと同じアイコンを置く", () => { // 【追加】テストケースを定義する関数
    const fixed = readFileSync("public/apple-touch-icon.png"); // 【追加】ファイル読込関数
    expect(fixed.equals(readFileSync("app/apple-icon.png"))).toBe(true); // 【追加】内容比較メソッド / ファイル読込関数 / 期待値関数
  });
});

describe("既存HPへの非影響", () => { // テストグループを定義する関数
  it("ルートのmanifest規約ファイルを置かず、HP共通レイアウトにmanifestを付けない", () => { // テストケースを定義する関数
    for (const name of ["manifest.ts", "manifest.json", "manifest.webmanifest"]) {
      expect(existsSync(`app/${name}`)).toBe(false); // 存在確認関数 / 期待値関数
    }
    const rootLayout = readFileSync("app/layout.tsx", "utf8"); // ファイル読込関数
    expect(rootLayout).not.toMatch(/manifest|appleWebApp/); // 正規表現照合の期待値関数
  });

  it("クラブアプリのレイアウトだけがmanifestをlinkする", () => { // テストケースを定義する関数
    const layout = readFileSync("app/(club-app)/club/[clubSlug]/layout.tsx", "utf8"); // ファイル読込関数
    expect(layout).toContain("manifest: CLUB_APP_MANIFEST_PATH"); // 期待値関数
  });
});
