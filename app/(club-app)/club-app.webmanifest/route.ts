// app/(club-app)/club-app.webmanifest/route.ts
// クラブアプリをホーム画面から起動するためのmanifestを配信する（認証不要・個人情報なし）

import {
  getClubAppManifest,//クラブアプリのmanifestを返す関数
} from "@/domain/club/account/club-app-manifest";

/**
 * manifestをJSONで返すGETハンドラー。
 * 固定の内容だけを返し、Cookieやユーザー情報は扱わない。
 * @returns application/manifest+json の応答
 */
export function GET(): Response {
  return new Response( // 標準のResponse型
    JSON.stringify(getClubAppManifest()), // JSON文字列化の標準関数 / manifestを返す関数
    {
      headers: {
        "Content-Type": "application/manifest+json; charset=utf-8",
      },
    },
  );
}
