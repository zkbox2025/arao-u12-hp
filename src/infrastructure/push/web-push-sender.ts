// src/infrastructure/push/web-push-sender.ts
// Web Pushを1通送る(VAPID署名・暗号化はweb-pushライブラリに任せる)。秘密鍵・endpointはログに出さない

import "server-only";

import {
  sendNotification,//通知を1通送るweb-pushライブラリの関数(Turbopackのため、default importではなく名前付きで取り込む)
} from "web-push";

import type {
  PushPayload,//通知の内容の型
} from "@/domain/club/push/push-notification-policy";

/** 送信結果。失敗の詳細(endpoint・応答本文)は含めない。 */
export type WebPushSendResult =
  | { ok: true }
  | { ok: false; statusCode: number | undefined; configMissing: boolean };

/** 通知をプッシュサービスが保持する最大秒数。24時間。 */
const PUSH_TTL_SECONDS = 60 * 60 * 24;

/** 送信先の端末の情報。 */
export type WebPushTarget = {
  endpoint: string; // 送信先URL
  p256dh: string; // 暗号化の公開鍵
  auth: string; // 認証シークレット
};

/**
 * 環境変数のVAPID設定を読む。足りない場合はnull。
 * @returns VAPID設定、またはnull
 */
function readVapidConfig(): { subject: string; publicKey: string; privateKey: string } | null {
  const subject = process.env.VAPID_SUBJECT?.trim();
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!subject || !publicKey || !privateKey) {
    return null;
  }
  return { subject, publicKey, privateKey };
}

/**
 * 通知を1通送る。例外は投げず、結果として返す。
 * @param target 送信先の端末
 * @param payload 通知の内容
 * @returns 送信結果
 */
export async function sendWebPush(
  target: WebPushTarget,
  payload: PushPayload,
): Promise<WebPushSendResult> {
  const config = readVapidConfig(); // VAPID設定を読む関数
  if (!config) {
    return { ok: false, statusCode: undefined, configMissing: true };
  }
  try {
    await sendNotification( // 通知送信のライブラリ関数
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(payload), // JSON文字列化の標準関数
      {
        TTL: PUSH_TTL_SECONDS,
        urgency: "normal",
        vapidDetails: config,
      },
    );
    return { ok: true };
  } catch (error) {
    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error
        ? Number((error as { statusCode: unknown }).statusCode) // 型アサーション: 応答コード
        : undefined;
    return {
      ok: false,
      statusCode: Number.isFinite(statusCode) ? statusCode : undefined,
      configMissing: false,
    };
  }
}
