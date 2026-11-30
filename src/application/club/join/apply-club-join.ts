// src/application/club/join/apply-club-join.ts
// 参加リンクからの申請を受け付ける(保護者。未ログイン)。
// 流れ:リンクの検証 → 回数制限 → 既存のメールの確認 → 確認前のAuthユーザーの作成
//       → 申請の作成 → 確認メールの送信(Resend)
// 設計:docs/implementation/phases/member-join-link-plan.md(5.2)

import "server-only";

import {
  buildClubJoinConfirmationUrl, // 確認ページのURLを作る関数
  resolveClubJoinOrigin, // URLのoriginを決める関数
} from "@/domain/club/join/join-link-url";
import { hasClubFeature } from "@/domain/club/plan-features"; // プランで機能が使えるかを判定する関数
import {
  sendClubJoinAlreadyRegisteredEmail, // 「登録済み」の案内メールを送る関数
  sendClubJoinConfirmationEmail, // 確認メールを送る関数
} from "@/lib/mail/club-join-mail";
import {
  checkAndRecordClubJoinRateLimit, // 回数制限を確認して記録する関数
} from "@/lib/security/club-join-rate-limit";
import { prisma } from "@/src/infrastructure/prisma/client"; // PrismaClient(DB接続)
import {
  findClubInvitationAuthUserByEmail, // Authの既存ユーザーをメールで探す関数(読取りのみ)
} from "@/src/infrastructure/prisma/repositories/club-invitation-repository";
import {
  cancelClubJoinRequestBeforeConfirmation, // 確認前の申請を取り消す関数
  createClubJoinRequest, // 申請を作る関数
  findUsableClubJoinLinkByTokenHash, // 使える参加リンクを探す関数
} from "@/src/infrastructure/prisma/repositories/club-join-repository";
import {
  createUnconfirmedClubJoinAuthUser, // 確認前のAuthユーザーを作る関数
  deleteUnconfirmedClubJoinAuthUser, // 確認前のAuthユーザーを取り消す関数
} from "@/src/infrastructure/supabase/club-join-auth";

/** 申請の入力。 */
export type ApplyClubJoinInput = {
  clubSlug: string; // Cookieの背景データのクラブ識別子
  tokenHash: string; // Cookieの背景データのトークンのハッシュ
  name: string; // 検証・正規化済みの名前
  email: string; // 検証・正規化済みのメール
  password: string; // 検証済みのパスワード(保存しない)
  ip: string; // 接続元のIPアドレス(回数制限でハッシュにする)
  userAgent: string | null; // User-Agent
};

/**
 * 申請の結果。画面の表示は、ACCEPTEDだけが成功で、新規・登録済みのメールでも同じにする。
 */
export type ApplyClubJoinResult =
  | { outcome: "ACCEPTED" } // 受け付けた(確認メール、または登録済みの案内を、送った)
  | { outcome: "LINK_UNAVAILABLE" } // リンクが、無効・期限切れ・別のクラブ・アプリ非対応
  | { outcome: "RATE_LIMITED" } // 回数の上限に達した
  | { outcome: "WEAK_PASSWORD" } // Authのパスワードの規則に合わない
  | { outcome: "LIMIT_REACHED" } // リンクの進行中の申請が、上限に達した
  | { outcome: "FAILED" }; // それ以外の失敗(設定・DB・メール送信の拒否など)

/**
 * 参加リンクからの申請を、受け付ける。
 * 失敗の詳細は、返さない(画面・ログに、メール・名前・ID・生のエラーを出さないため)。
 * @param input 背景データ・入力値・接続元の情報。
 * @returns 申請の結果。
 */
export async function applyClubJoin(
  input: ApplyClubJoinInput, // 申請の入力の型
): Promise<ApplyClubJoinResult> {
  const link = await findUsableClubJoinLinkByTokenHash({ tokenHash: input.tokenHash }); // 使える参加リンクを探す関数

  if (
    !link ||
    link.clubSlug !== input.clubSlug || // Cookieのクラブ識別子と、リンクのクラブが一致すること
    !hasClubFeature(link.planType, "CLUB_APP") // アプリを使えるプランであること
  ) {
    return { outcome: "LINK_UNAVAILABLE" };
  }

  const club = await prisma.club.findUnique({ // クラブを1件取得するPrismaのメソッド
    where: { id: link.clubId },
    select: { appBaseUrl: true, timezone: true },
  });
  const origin = club
    ? resolveClubJoinOrigin({ // URLのoriginを決める関数
        clubAppBaseUrl: club.appBaseUrl,
        fallbackOrigin: process.env.APP_BASE_URL,
        isProduction: process.env.NODE_ENV === "production",
      })
    : null;

  if (!club || !origin) {
    return { outcome: "FAILED" }; // 確認メールのURLを作れないなら、何も作らない
  }

  const rateLimit = await checkAndRecordClubJoinRateLimit({ // 回数制限を確認して記録する関数
    ip: input.ip,
    email: input.email,
    userAgent: input.userAgent,
  });

  if (!rateLimit.allowed) {
    return { outcome: "RATE_LIMITED" };
  }

  const existing = await findClubInvitationAuthUserByEmail(input.email); // 既存のAuthユーザーを探す関数(読取りのみ)

  if (existing) {
    return notifyAlreadyRegistered(link.clubName, input.email); // 既存の場合の応答(画面は、新規と同じ)
  }

  const created = await createUnconfirmedClubJoinAuthUser({ // 確認前のAuthユーザーを作る関数
    email: input.email,
    password: input.password,
  });

  if (created.outcome === "EMAIL_EXISTS") {
    return notifyAlreadyRegistered(link.clubName, input.email); // 同時に作られた場合も、既存と同じ扱い
  }

  if (created.outcome === "WEAK_PASSWORD") {
    return { outcome: "WEAK_PASSWORD" };
  }

  if (created.outcome !== "CREATED") {
    return { outcome: "FAILED" };
  }

  const rollbackAuthUser = async (): Promise<void> => { // 作ったAuthユーザーの取り消し(失敗しても、Cronが後で整理する)
    await deleteUnconfirmedClubJoinAuthUser({ // 確認前のAuthユーザーを取り消す関数
      authUserId: created.authUserId,
      email: input.email,
    });
  };

  let request: Awaited<ReturnType<typeof createClubJoinRequest>>;

  try {
    request = await createClubJoinRequest({ // 申請を作る関数
      linkId: link.id,
      clubId: link.clubId,
      authUserId: created.authUserId,
      email: input.email,
      name: input.name,
    });
  } catch {
    await rollbackAuthUser();
    return { outcome: "FAILED" };
  }

  if (request.outcome !== "CREATED") {
    await rollbackAuthUser();

    return request.outcome === "LIMIT_REACHED"
      ? { outcome: "LIMIT_REACHED" }
      : request.outcome === "LINK_NOT_USABLE"
        ? { outcome: "LINK_UNAVAILABLE" }
        : { outcome: "FAILED" };
  }

  const delivery = await sendClubJoinConfirmationEmail({ // 確認メールを送る関数(受付成功と、配送完了は、別)
    requestId: request.request.id,
    email: input.email,
    name: input.name,
    clubName: link.clubName,
    confirmationUrl: buildClubJoinConfirmationUrl({ // 確認ページのURLを作る関数
      origin,
      confirmationTokenHash: created.confirmationTokenHash,
    }),
    confirmationExpiresAt: request.request.confirmationExpiresAt,
    timeZone: club.timezone,
  });

  if (delivery.outcome === "REJECTED") {
    // 明確に拒否された場合だけ、再申請できるように、後始末する(結果不明の場合は、配送済みかもしれないため残す)
    await cancelClubJoinRequestBeforeConfirmation({ // 確認前の申請を取り消す関数
      requestId: request.request.id,
      clubId: link.clubId,
      authUserId: created.authUserId,
    }).catch(() => false);
    await rollbackAuthUser();

    return { outcome: "FAILED" };
  }

  return { outcome: "ACCEPTED" };
}

/**
 * 既存のメールの場合の応答。「登録済み」の案内メールを送り(失敗しても、画面には出さない)、成功として返す。
 * 画面の表示は、新規の場合と同じにする(アカウントの有無を、推測させない)。
 * @param clubName クラブ名。
 * @param email 宛先のメール。
 * @returns ACCEPTED。
 */
async function notifyAlreadyRegistered(
  clubName: string,
  email: string,
): Promise<ApplyClubJoinResult> {
  await sendClubJoinAlreadyRegisteredEmail({ clubName, email }).catch(() => undefined); // 案内メールを送る関数(結果は、画面に出さない)

  return { outcome: "ACCEPTED" };
}
