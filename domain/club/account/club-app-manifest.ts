// domain/club/account/club-app-manifest.ts
// クラブアプリをスマホのホーム画面に追加して起動するときの設定情報

/** ホーム画面から起動するときの入口URL。トークン・確認コードを含まない通常のログイン入口。 */
export const CLUB_APP_START_URL = "/club-login";

/** manifestを配信するパス。クラブアプリの画面だけが、このURLをlinkする。 */
export const CLUB_APP_MANIFEST_PATH = "/club-app.webmanifest";

/**
 * manifestに載せるアイコン1つ分の型。
 */
type ClubAppManifestIcon = {
  src: string; // 公開パスのアイコン画像
  sizes: string; // 画像の大きさ（例: 192x192）
  type: string; // 画像のMIME種別
  purpose: "any"; // 通常の用途
};

/**
 * クラブアプリのmanifestの型。
 */
export type ClubAppManifest = {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: "standalone";
  lang: string;
  background_color: string;
  theme_color: string;
  icons: ClubAppManifestIcon[];
};

/**
 * クラブアプリのmanifestを返す。
 * 起動URLは固定の入口で、ヘルプや登録リンクなどの一時的なページには固定しない。
 * @returns manifestとして配信するオブジェクト
 */
export function getClubAppManifest(): ClubAppManifest {
  return {
    id: CLUB_APP_START_URL,
    name: "ARAO U-12 クラブアプリ",
    short_name: "ARAO U-12",
    description: "クラブのイベントやお知らせを確認できるアプリです。",
    start_url: CLUB_APP_START_URL,
    scope: "/",
    display: "standalone",
    lang: "ja",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      {
        src: "/club-app/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/club-app/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
