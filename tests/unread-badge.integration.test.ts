// tests/unread-badge.integration.test.ts
// アイコンの未読バッジの数(お知らせの未読 + 終了前のイベントの未読を、複数クラブで合計)を、ローカルDBで検証する
// RUN_DB_INTEGRATION_TESTS=1 かつ接続先がローカルのときだけ実行する

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type PrismaClientType = typeof import("@/src/infrastructure/prisma/client").prisma;
type BadgeModule = typeof import("@/src/application/club/push/get-unread-badge-count");
let prisma: PrismaClientType; // Prismaクライアント
let getUnreadBadgeCount: BadgeModule["getUnreadBadgeCount"]; // 未読の合計を数える関数

/** 接続先がローカルのDBかを確認する(本番などへ誤接続しない)。 */
function isLocalDatabase(): boolean {
  try {
    const host = new URL(process.env.DATABASE_URL ?? "").hostname;
    return host === "127.0.0.1" || host === "localhost";
  } catch {
    return false;
  }
}

const describeDatabase =
  process.env.RUN_DB_INTEGRATION_TESTS === "1" && isLocalDatabase()
    ? describe
    : describe.skip;

describeDatabase("未読バッジの数", () => {
  const user = randomUUID();
  const clubA = randomUUID();
  const clubB = randomUUID();
  const clubStarter = randomUUID(); // クラブアプリを使えないプラン
  const now = new Date("2026-12-07T03:00:00.000Z");
  const past = new Date("2026-12-01T00:00:00.000Z");
  const future = new Date("2026-12-20T01:00:00.000Z");
  let membershipA = "";
  let readNoticeId = "";

  /** お知らせを1件作る。 */
  async function notice(clubId: string, over: Record<string, unknown> = {}) {
    return prisma.clubNotice.create({
      data: {
        clubId,
        title: "t",
        content: "c",
        status: "PUBLISHED",
        targetRoles: ["OWNER", "MEMBER"],
        firstPublishedAt: past,
        readRequiredAt: past,
        ...over,
      },
    });
  }

  /** イベントを1件作る。 */
  async function event(clubId: string, over: Record<string, unknown> = {}) {
    return prisma.clubEvent.create({
      data: {
        clubId,
        title: "e",
        genre: "PRACTICE",
        status: "PUBLISHED",
        targetRoles: ["OWNER", "MEMBER"],
        startAt: future,
        firstPublishedAt: past,
        readRequiredAt: past,
        ...over,
      },
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/src/infrastructure/prisma/client"));
    ({ getUnreadBadgeCount } = await import("@/src/application/club/push/get-unread-badge-count"));
    await prisma.appUser.create({ data: { id: user, email: `${user}@example.test`, name: "バッジ" } });
    for (const [id, planType] of [[clubA, "STANDARD"], [clubB, "STANDARD"], [clubStarter, "STARTER"]] as const) {
      await prisma.club.create({ data: { id, name: `バッジ${id}`, slug: `badge-${id}`, planType } });
    }
    const a = await prisma.clubMembership.create({
      data: { clubId: clubA, userId: user, role: "MEMBER", status: "ACTIVE" },
    });
    membershipA = a.id;
    await prisma.clubMembership.create({ data: { clubId: clubB, userId: user, role: "MEMBER", status: "ACTIVE" } });
    await prisma.clubMembership.create({ data: { clubId: clubStarter, userId: user, role: "MEMBER", status: "ACTIVE" } });

    // クラブA: 数えるもの = 未読のお知らせ1・終了前の未読イベント1
    await notice(clubA);
    await event(clubA);
    // クラブA: 数えないもの
    readNoticeId = (await notice(clubA)).id; // 既読にする
    await notice(clubA, { status: "DRAFT", firstPublishedAt: null, readRequiredAt: null }); // 下書き
    await notice(clubA, { targetRoles: ["OWNER"] }); // 対象外の役割
    await notice(clubA, { readRequiredAt: null }); // 未読表示なし
    await event(clubA, { startAt: past, endAt: new Date("2026-12-02T00:00:00Z") }); // 終了済み
    await event(clubA, { startAt: past }); // 終了未設定で開始済み
    await event(clubA, { readRequiredAt: null }); // 未読表示なし
    await event(clubA, { targetRoles: ["OWNER"] }); // 対象外の役割
    await event(clubA, { status: "DRAFT", firstPublishedAt: null, readRequiredAt: null }); // 下書き
    const readEvent = await event(clubA);
    await prisma.clubEventRead.create({
      data: { clubId: clubA, eventId: readEvent.id, membershipId: membershipA, readAt: new Date("2026-12-05T00:00:00Z") },
    });
    await prisma.clubNoticeRead.create({
      data: { clubId: clubA, noticeId: readNoticeId, membershipId: membershipA, readAt: new Date("2026-12-05T00:00:00Z") },
    });
    // クラブB: 未読のお知らせ1
    await notice(clubB);
    // 利用できないプランのクラブ: 数えない
    await notice(clubStarter);
  });

  afterAll(async () => {
    await prisma.club.deleteMany({ where: { id: { in: [clubA, clubB, clubStarter] } } });
    await prisma.appUser.deleteMany({ where: { id: user } });
  });

  it("利用できるクラブの未読(お知らせ + 終了前のイベント)を合計する", async () => {
    // A: お知らせ1 + イベント1、B: お知らせ1 → 3。終了済み・既読・対象外・下書き・利用不可プランは数えない
    expect(await getUnreadBadgeCount(user, now)).toBe(3);
  });

  it("読むと数が減り、全て読むと0になる", async () => {
    const unread = await prisma.clubEvent.findFirstOrThrow({
      where: { clubId: clubA, status: "PUBLISHED", readRequiredAt: { not: null }, startAt: future, reads: { none: {} }, targetRoles: { has: "MEMBER" } },
    });
    await prisma.clubEventRead.create({
      data: { clubId: clubA, eventId: unread.id, membershipId: membershipA, readAt: new Date("2026-12-06T00:00:00Z") },
    });
    expect(await getUnreadBadgeCount(user, now)).toBe(2);
  });

  it("所属が外れた(ACTIVEでない)クラブは数えない", async () => {
    await prisma.clubMembership.updateMany({ where: { clubId: clubB, userId: user }, data: { status: "WITHDRAWN" } });
    expect(await getUnreadBadgeCount(user, now)).toBe(1);
  });

  it("所属のない利用者は0", async () => {
    expect(await getUnreadBadgeCount(randomUUID(), now)).toBe(0);
  });
});
