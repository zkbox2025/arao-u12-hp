// src/application/club/account/get-add-to-home-screen-keys.ts
// 「アイコンをホーム画面に追加」の案内で、利用者とログインを区別するための、ハッシュ化した印を作る

import "server-only";

import { createHash } from "node:crypto";
import { cache } from "react"; // 【追加】同じリクエスト内で結果を使い回す関数

import {
  getVerifiedClubInvitationSession,//検証済みのログインセッション（利用者ID・セッションID）を返す関数
} from "@/src/infrastructure/supabase/club-invitation-session";

/**
 * 案内の保存キーに使う、利用者とログインの印の型。
 */
export type AddToHomeScreenKeys = {
  userKey: string; // 利用者ごとの印（ユーザーIDのハッシュ）
  loginKey: string; // ログインごとの印（セッションIDのハッシュ。トークン更新では変わらない）
};

/**
 * 文字列を、用途の名前付きでSHA-256にし、先頭32文字を返す。
 * @param purpose 用途の名前（利用者用とログイン用で値を分ける）
 * @param value ハッシュ化する元の値
 * @returns 元の値へ戻せないハッシュ文字列
 */
function hashKey(purpose: string, value: string): string {
  return createHash("sha256") // ハッシュ生成の標準関数
    .update(`${purpose}:${value}`) // 入力追加メソッド
    .digest("hex") // 16進文字列化メソッド
    .slice(0, 32);
}

/**
 * 現在のログイン（セッションID）と利用者の印（ユーザーID）を作る。
 * セッションIDは、新しくログインするたびに変わり、画面移動・再読み込み・
 * ブラウザー再起動・トークンの自動更新では変わらない。
 * 認証済みの利用者と一致しない場合や、取得できない場合はnullを返す（案内は出さない）。
 * @param expectedUserId 認可済みの利用者ID（Supabase Authのuser.id）
 * @returns 印、またはnull
 */
export const getAddToHomeScreenKeys = cache(async function getAddToHomeScreenKeys(
  expectedUserId: string,
): Promise<AddToHomeScreenKeys | null> {
  const session = await getVerifiedClubInvitationSession(); // 検証済みセッションを返す関数
  if (!session || session.user.id !== expectedUserId) {
    return null;
  }
  return {
    userKey: hashKey("a2hs-user", session.user.id), // ハッシュ関数
    loginKey: hashKey("a2hs-login", session.sessionId), // ハッシュ関数
  };
});
