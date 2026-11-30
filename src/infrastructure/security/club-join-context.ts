// src/infrastructure/security/club-join-context.ts
// 参加リンクのURL(クラブ識別子+トークン)を、短時間のCookieに移すための、背景データの作成・変換・検証。
// URLに生トークンを残さないため、Cookieには、トークンのハッシュだけを入れる。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.2)

import "server-only";

import { randomUUID } from "node:crypto"; // 一時的なIDを作るNode標準の関数

import { isRequestId } from "@/domain/shared/request-id"; // UUID v4形式かを検査する関数

import { hashToken } from "./token"; // 生トークンをSHA-256でハッシュ化する関数

/** 参加リンクの背景データを入れるCookieの名前。 */
export const CLUB_JOIN_CONTEXT_COOKIE_NAME = "club-join-context";

/** 背景データ(Cookie)の有効期間。リンクを開いてから、申請を送るまでの猶予(30分)。 */
export const CLUB_JOIN_CONTEXT_TTL_MILLISECONDS = 30 * 60 * 1_000;

const MAX_QUERY_LENGTH = 2_048; // クエリ全体の最大の長さ
const MAX_COOKIE_LENGTH = 1_024; // Cookieの値の最大の長さ
const MAX_CLUB_SLUG_LENGTH = 255; // クラブ識別子の最大の長さ
const CLUB_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u; // クラブ識別子の形式
const RAW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/u; // 生トークン(base64url 43文字)の形式
const TOKEN_HASH_PATTERN = /^[a-f0-9]{64}$/u; // トークンのハッシュ(SHA-256の小文字16進)の形式

/** 参加リンクの背景データ。生トークンは持たない。 */
export type ClubJoinContext = {
  clubSlug: string; // クラブのURL識別子
  tokenHash: string; // 生トークンのSHA-256ハッシュ
  contextId: string; // この背景データの一時的なID(UUID v4)
  expiresAt: number; // 有効期限(ミリ秒のUNIX時刻)
};

/**
 * クラブ識別子の形式を検査する。
 * @param value 検査する値。
 * @returns 正しい形式ならtrue。
 */
function isClubSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_CLUB_SLUG_LENGTH &&
    CLUB_SLUG_PATTERN.test(value) // 形式を正規表現で検査する標準の関数
  );
}

/**
 * 現在時刻が、安全に計算できる値かを検査する。
 * @param now 現在時刻(ミリ秒)。
 * @returns 計算できるならtrue。
 */
function isContextTime(now: number): boolean {
  return (
    Number.isSafeInteger(now) && // 安全な整数かを検査する標準の関数
    now >= 0 &&
    Number.isSafeInteger(now + CLUB_JOIN_CONTEXT_TTL_MILLISECONDS)
  );
}

/**
 * 参加リンクのクエリ(clubSlugとtoken)から、背景データを作る。
 * @param query URLのクエリ。キーは、clubSlugとtokenの2つだけを許す。
 * @param now 現在時刻(ミリ秒。試験で固定するための任意の値)。
 * @returns 背景データ。形式が不正ならnull。
 */
export function createClubJoinContext(
  query: URLSearchParams, // クエリの標準の型
  now: number = Date.now(),
): ClubJoinContext | null {
  if (
    !isContextTime(now) ||
    query.toString().length > MAX_QUERY_LENGTH ||
    Array.from(query.keys()).length !== 2 ||
    query.getAll("clubSlug").length !== 1 ||
    query.getAll("token").length !== 1
  ) {
    return null;
  }

  const clubSlug = query.get("clubSlug");
  const rawToken = query.get("token");

  if (
    !isClubSlug(clubSlug) || // クラブ識別子を検査する関数
    typeof rawToken !== "string" ||
    !RAW_TOKEN_PATTERN.test(rawToken)
  ) {
    return null;
  }

  return {
    clubSlug,
    tokenHash: hashToken(rawToken), // 生トークンをハッシュにする関数
    contextId: randomUUID(), // 一時的なIDを作る関数
    expiresAt: now + CLUB_JOIN_CONTEXT_TTL_MILLISECONDS,
  };
}

/**
 * 背景データを、Cookieに入れられる文字列(base64url)にする。
 * @param context 背景データ。
 * @returns base64urlの文字列。
 */
export function serializeClubJoinContext(
  context: ClubJoinContext, // 参加リンクの背景データの型
): string {
  const value = JSON.stringify({ // オブジェクトをJSON文字列にする標準の関数
    clubSlug: context.clubSlug,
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
export function parseClubJoinContext(
  value: unknown,
  now: number = Date.now(),
): ClubJoinContext | null {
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
      Object.keys(context).length !== 4 ||
      !("clubSlug" in context) ||
      !isClubSlug(context.clubSlug) ||
      !("tokenHash" in context) ||
      typeof context.tokenHash !== "string" ||
      !TOKEN_HASH_PATTERN.test(context.tokenHash) ||
      !("contextId" in context) ||
      !isRequestId(context.contextId) || // UUID v4形式かを検査する関数
      !("expiresAt" in context) ||
      typeof context.expiresAt !== "number" ||
      !Number.isSafeInteger(context.expiresAt) ||
      context.expiresAt <= now ||
      context.expiresAt > now + CLUB_JOIN_CONTEXT_TTL_MILLISECONDS
    ) {
      return null;
    }

    return {
      clubSlug: context.clubSlug,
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
export function getClubJoinContextCookieOptions() {
  return {
    httpOnly: true, // JavaScriptからCookieを読めなくする
    sameSite: "lax" as const, // 他サイトからの送信を制限する
    secure: process.env.NODE_ENV === "production", // 本番は暗号化通信のみ
    path: "/",
    maxAge: CLUB_JOIN_CONTEXT_TTL_MILLISECONDS / 1_000, // 秒に直す
  };
}
