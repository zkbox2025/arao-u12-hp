// src/infrastructure/security/club-join-confirm-context.ts
// 参加申請の確認メールのリンク(token_hash)を、短時間のCookieに移すための、背景データの作成・変換・検証。
// URLにトークンを残さず、リンクを開いただけでは確認を完了しない(ボタンのPOSTで確認する)ために使う。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.3)

import "server-only";

import { randomUUID } from "node:crypto"; // 一時的なIDを作るNode標準の関数

import { isRequestId } from "@/domain/shared/request-id"; // UUID v4形式かを検査する関数

/** 確認メールの背景データを入れるCookieの名前。 */
export const CLUB_JOIN_CONFIRM_COOKIE_NAME = "club-join-confirm-context";

/** 背景データ(Cookie)の有効期間。リンクを開いてから、ボタンを押すまでの猶予(30分)。 */
export const CLUB_JOIN_CONFIRM_TTL_MILLISECONDS = 30 * 60 * 1_000;

const MAX_COOKIE_LENGTH = 1_024; // Cookieの値の最大の長さ
const TOKEN_HASH_PATTERN = /^[A-Za-z0-9_-]{16,256}$/u; // Authの確認用トークン(ハッシュ)の形式

/** 確認メールの背景データ。 */
export type ClubJoinConfirmContext = {
  tokenHash: string; // Authの確認用トークン(ハッシュ)。ログ・画面に出さない
  contextId: string; // この背景データの一時的なID(UUID v4)
  expiresAt: number; // 有効期限(ミリ秒のUNIX時刻)
};

/**
 * 現在時刻が、安全に計算できる値かを検査する。
 * @param now 現在時刻(ミリ秒)。
 * @returns 計算できるならtrue。
 */
function isContextTime(now: number): boolean {
  return (
    Number.isSafeInteger(now) && // 安全な整数かを検査する標準の関数
    now >= 0 &&
    Number.isSafeInteger(now + CLUB_JOIN_CONFIRM_TTL_MILLISECONDS)
  );
}

/**
 * 確認メールのクエリ(token_hashだけ)から、背景データを作る。
 * @param query URLのクエリ。キーは、token_hashの1つだけを許す。
 * @param now 現在時刻(ミリ秒。試験で固定するための任意の値)。
 * @returns 背景データ。形式が不正ならnull。
 */
export function createClubJoinConfirmContext(
  query: URLSearchParams, // クエリの標準の型
  now: number = Date.now(),
): ClubJoinConfirmContext | null {
  const tokenHash = query.get("token_hash"); // クエリの値を取り出す標準のメソッド

  if (
    !isContextTime(now) ||
    Array.from(query.keys()).length !== 1 || // キーが1つだけかを確認する標準の関数
    query.getAll("token_hash").length !== 1 ||
    typeof tokenHash !== "string" ||
    !TOKEN_HASH_PATTERN.test(tokenHash) // 形式を正規表現で検査する標準の関数
  ) {
    return null;
  }

  return {
    tokenHash,
    contextId: randomUUID(), // 一時的なIDを作る関数
    expiresAt: now + CLUB_JOIN_CONFIRM_TTL_MILLISECONDS,
  };
}

/**
 * 背景データを、Cookieに入れられる文字列(base64url)にする。
 * @param context 背景データ。
 * @returns base64urlの文字列。
 */
export function serializeClubJoinConfirmContext(
  context: ClubJoinConfirmContext, // 確認メールの背景データの型
): string {
  const value = JSON.stringify({ // オブジェクトをJSON文字列にする標準の関数
    tokenHash: context.tokenHash,
    contextId: context.contextId,
    expiresAt: context.expiresAt,
  });

  return Buffer.from(value, "utf8").toString("base64url"); // base64urlにする標準の関数
}

/**
 * Cookieの文字列から、背景データを復元する。形式・期限が不正ならnull。
 * @param value Cookieの値。
 * @param now 現在時刻(ミリ秒。試験で固定するための任意の値)。
 * @returns 背景データ。不正・期限切れならnull。
 */
export function parseClubJoinConfirmContext(
  value: unknown,
  now: number = Date.now(),
): ClubJoinConfirmContext | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_COOKIE_LENGTH ||
    !/^[A-Za-z0-9_-]+$/u.test(value) ||
    !isContextTime(now)
  ) {
    return null;
  }

  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8"); // base64urlを文字列に戻す標準の関数

    if (Buffer.from(decoded, "utf8").toString("base64url") !== value) {
      return null; // 正規の形でなければ、拒否する
    }

    const context: unknown = JSON.parse(decoded); // JSON文字列をオブジェクトにする標準の関数

    if (
      typeof context !== "object" ||
      context === null ||
      Array.isArray(context) ||
      Object.keys(context).length !== 3 ||
      !("tokenHash" in context) ||
      typeof context.tokenHash !== "string" ||
      !TOKEN_HASH_PATTERN.test(context.tokenHash) ||
      !("contextId" in context) ||
      !isRequestId(context.contextId) || // UUID v4形式かを検査する関数
      !("expiresAt" in context) ||
      typeof context.expiresAt !== "number" ||
      !Number.isSafeInteger(context.expiresAt) ||
      context.expiresAt <= now ||
      context.expiresAt > now + CLUB_JOIN_CONFIRM_TTL_MILLISECONDS
    ) {
      return null;
    }

    return {
      tokenHash: context.tokenHash,
      contextId: context.contextId,
      expiresAt: context.expiresAt,
    };
  } catch {
    return null; // 壊れた値は、理由を出さずに拒否する
  }
}

/**
 * 背景データのCookieの属性(JavaScriptから読めない・同一サイト・本番はHTTPSのみ・30分)を返す。
 * @returns Cookieの属性。
 */
export function getClubJoinConfirmCookieOptions() {
  return {
    httpOnly: true, // JavaScriptからCookieを読めなくする
    sameSite: "lax" as const, // 他サイトからの送信を制限する
    secure: process.env.NODE_ENV === "production", // 本番は暗号化通信のみ
    path: "/",
    maxAge: CLUB_JOIN_CONFIRM_TTL_MILLISECONDS / 1_000, // 秒に直す
  };
}
