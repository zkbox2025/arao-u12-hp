// lib/security/club-join-rate-limit.ts
// 参加リンクからの申請の回数制限。IPとメールを、ハッシュにして、既存の送信記録(FormSubmissionLog)で数える。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.6)
//
// 制限(許可された申請だけを数える):
// 1. 同じIP:10分に20回まで(会場のWi-Fiなどで、同時に複数人が申請する場合を考慮して、緩めにする)
// 2. 同じメール:1時間に3回まで(他人のアドレスへの、メール爆撃を防ぐ)

import "server-only";

import { prisma } from "@/src/infrastructure/prisma/client"; // PrismaClient(DB接続)

import { hashValue } from "./hash"; // IP・メールを、ハッシュにする関数
import { saveSubmissionLog } from "./submission-log"; // 送信記録を保存する関数

const TEN_MINUTES_MS = 10 * 60 * 1_000;
const ONE_HOUR_MS = 60 * 60 * 1_000;

/** 同じIPの、10分あたりの上限。 */
export const CLUB_JOIN_MAX_PER_IP_IN_TEN_MINUTES = 20;

/** 同じメールの、1時間あたりの上限。 */
export const CLUB_JOIN_MAX_PER_EMAIL_IN_ONE_HOUR = 3;

/** 回数制限の判定結果。 */
export type ClubJoinRateLimitResult =
  | { allowed: true } // 受け付けてよい
  | { allowed: false }; // 回数の上限に達した(理由は、画面に出さない)

/**
 * 申請の回数制限を確認し、結果を、送信記録に残す。
 * @param input IP・メール(正規化済み)・User-Agent。
 * @param now 現在日時(試験で固定するための任意の値)。
 * @returns 受け付けてよいか。記録には、ハッシュだけを残す。
 */
export async function checkAndRecordClubJoinRateLimit(
  input: {
    ip: string; // 接続元のIPアドレス
    email: string; // 正規化済みのメールアドレス
    userAgent: string | null; // User-Agent
  },
  now: Date = new Date(),
): Promise<ClubJoinRateLimitResult> {
  const ipHash = hashValue(input.ip); // IPをハッシュにする関数
  const emailHash = hashValue(input.email.toLowerCase().trim()); // メールをハッシュにする関数

  const [countByIp, countByEmail] = await Promise.all([
    prisma.formSubmissionLog.count({ // 条件に合う記録を数えるPrismaのメソッド
      where: {
        formType: "CLUB_JOIN_APPLICATION",
        ipHash,
        result: "ALLOWED",
        createdAt: { gte: new Date(now.getTime() - TEN_MINUTES_MS) },
      },
    }),
    prisma.formSubmissionLog.count({
      where: {
        formType: "CLUB_JOIN_APPLICATION",
        emailHash,
        result: "ALLOWED",
        createdAt: { gte: new Date(now.getTime() - ONE_HOUR_MS) },
      },
    }),
  ]);

  const reason =
    countByIp >= CLUB_JOIN_MAX_PER_IP_IN_TEN_MINUTES
      ? "TOO_MANY_REQUESTS_BY_IP"
      : countByEmail >= CLUB_JOIN_MAX_PER_EMAIL_IN_ONE_HOUR
        ? "TOO_MANY_REQUESTS_BY_EMAIL"
        : null;

  await saveSubmissionLog({ // 送信記録を保存する関数
    formType: "CLUB_JOIN_APPLICATION",
    ipHash,
    emailHash,
    userAgent: input.userAgent,
    result: reason === null ? "ALLOWED" : "BLOCKED",
    reason,
  });

  return reason === null ? { allowed: true } : { allowed: false };
}
