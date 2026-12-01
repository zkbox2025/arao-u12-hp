// src/application/club/join/approve-club-join-request.ts
// OWNERによる参加申請の承認。会員を作り、登録完了のメールを送る(メールは、ベストエフォート)。
// 設計:docs/implementation/phases/member-join-link-plan.md(5.4)

import "server-only";

import { sendClubJoinApprovedEmail } from "@/lib/mail/club-join-mail"; // 登録完了メールの送信を依頼する関数
import { resolveClubJoinOrigin } from "@/domain/club/join/join-link-url"; // URLのoriginを決める関数
import { prisma } from "@/src/infrastructure/prisma/client"; // PrismaClient(DB接続)
import {
  approveClubJoinRequest, // 申請を承認し、会員を作るRepository関数
  type ApproveClubJoinRequestResult, // 承認の結果の型
} from "@/src/infrastructure/prisma/repositories/club-join-repository";

/** 承認の処理の結果。メールの結果は、承認の成否とは、別。 */
export type ApproveClubJoinRequestWithNoticeResult =
  | {
      outcome: "APPROVED"; // 承認した(会員を作った)
      notice: "ACCEPTED" | "FAILED"; // 登録完了メール:Resendが受け付けた / 送れなかった(配送の完了ではない)
    }
  | Exclude<ApproveClubJoinRequestResult, { outcome: "APPROVED" }>; // 承認できなかった理由(固定)

/**
 * 申請を承認し、登録完了のメールを送る。メールを送れなくても、承認は取り消さない。
 * @param input 認可済みのクラブid・OWNERの所属id・申請id。
 * @returns 承認の結果と、メールの受付の結果。個人情報は、返さない。
 */
export async function approveClubJoinRequestWithNotice(input: {
  clubId: string; // 認可済みのクラブid(クライアントの入力ではない)
  actorMembershipId: string; // 操作するOWNERの所属id
  requestId: string; // 申請のid
}): Promise<ApproveClubJoinRequestWithNoticeResult> {
  const result = await approveClubJoinRequest(input); // 申請を承認し、会員を作るRepository関数

  if (result.outcome !== "APPROVED") {
    return result;
  }

  try {
    const club = await prisma.club.findUnique({ // クラブを1件取得するPrismaのメソッド
      where: { id: input.clubId },
      select: { name: true, appBaseUrl: true },
    });
    const origin = club
      ? resolveClubJoinOrigin({ // URLのoriginを決める関数
          clubAppBaseUrl: club.appBaseUrl,
          fallbackOrigin: process.env.APP_BASE_URL,
          isProduction: process.env.NODE_ENV === "production",
        })
      : null;

    if (!club || !origin) {
      return { outcome: "APPROVED", notice: "FAILED" }; // URLを作れないときは、メールを送らない
    }

    const sent = await sendClubJoinApprovedEmail({ // 登録完了メールの送信を依頼する関数
      requestId: input.requestId,
      email: result.email,
      name: result.name,
      clubName: club.name,
      loginUrl: new URL("/club-login", origin).toString(), // ログインページのURLを組み立てる標準のコンストラクタ
    });

    return { outcome: "APPROVED", notice: sent.outcome === "ACCEPTED" ? "ACCEPTED" : "FAILED" };
  } catch {
    return { outcome: "APPROVED", notice: "FAILED" }; // 承認は完了している。生のエラーは、出さない
  }
}
