// tests/club-push-delivery.integration.test.ts
// 通知(Web Push)の送信待ちの作成・重複防止・リース競合・再試行・送信直前の再確認を、ローカルDBで検証する
// 外部への実送信はモックに置き換える。RUN_DB_INTEGRATION_TESTS=1 かつ接続先がローカルのときだけ実行する

import {
  randomUUID,
} from "node:crypto";

import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

/** 外部送信とafter()のモック。実際のプッシュサービスへは通信しない。 */
const mocks = vi.hoisted(() => ({
  sendWebPush: vi.fn(),
  afterCallbacks: [] as Array<() => Promise<void>>,
}));

vi.mock("@/src/infrastructure/push/web-push-sender", () => ({
  sendWebPush: mocks.sendWebPush,
}));

vi.mock("next/server", () => ({
  after: (callback: () => Promise<void>) => {
    mocks.afterCallbacks.push(callback);
  },
}));

/*
 * DATABASE_URLがない通常のテスト実行で読み込みに失敗しないよう、
 * DBを使うモジュールは、実行する場合だけ動的に読み込む。
 */
type PrismaClientType = typeof import("@/src/infrastructure/prisma/client").prisma;
type NotifyModule = typeof import("@/src/application/club/push/notify-club-content-push");
type SendModule = typeof import("@/src/application/club/push/send-pending-push-deliveries");
let prisma: PrismaClientType; // Prismaクライアント
let enqueueClubPushDeliveries: NotifyModule["enqueueClubPushDeliveries"]; // 送信待ちを作る関数
let notifyClubContentPush: NotifyModule["notifyClubContentPush"]; // 保存成功後に送信待ちを作って送り始める関数
let sendPendingPushDeliveries: SendModule["sendPendingPushDeliveries"]; // 送信待ちを取り出して送る関数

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

describeDatabase("ClubPushDelivery", () => {
  const clubA = randomUUID(); // 通知の対象クラブ
  const clubB = randomUUID(); // 別クラブ
  const actorUser = randomUUID(); // 投稿する人(OWNER)
  const memberUser = randomUUID(); // 会員(端末2台)
  const officerUser = randomUUID(); // 役員(対象外の役割)
  const clubBUser = randomUUID(); // 別クラブの会員
  const userIds = [actorUser, memberUser, officerUser, clubBUser];
  const subs = {
    actor: randomUUID(),
    member1: randomUUID(),
    member2: randomUUID(),
    officer: randomUUID(),
    clubB: randomUUID(),
  };
  const noticeA = randomUUID(); // クラブAの公開済みお知らせ(対象: OWNER・MEMBER)
  const eventB = randomUUID(); // クラブBの公開済みイベント

  /** 送信モックを成功にする。 */
  function mockSendOk() {
    mocks.sendWebPush.mockResolvedValue({ ok: true });
  }

  /** 送信待ちを1件、直接作る。 */
  async function createDelivery(input: {
    subscriptionId: string;
    userId: string;
    clubId?: string;
    noticeId?: string | null;
    eventId?: string | null;
    operationId?: string;
    status?: "PENDING" | "PROCESSING";
    nextAttemptAt?: Date;
    leaseExpiresAt?: Date | null;
    attemptCount?: number;
  }) {
    return prisma.clubPushDelivery.create({
      data: {
        clubId: input.clubId ?? clubA,
        subscriptionId: input.subscriptionId,
        userId: input.userId,
        noticeId: input.noticeId === undefined ? noticeA : input.noticeId,
        eventId: input.eventId ?? null,
        kind: input.eventId ? "EVENT_CREATED" : "NOTICE_CREATED",
        operationId: input.operationId ?? randomUUID(),
        status: input.status ?? "PENDING",
        nextAttemptAt: input.nextAttemptAt ?? new Date(Date.now() - 1000),
        leaseExpiresAt: input.leaseExpiresAt ?? null,
        claimToken: input.status === "PROCESSING" ? randomUUID() : null,
        attemptCount: input.attemptCount ?? 0,
      },
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/src/infrastructure/prisma/client"));
    ({ enqueueClubPushDeliveries, notifyClubContentPush } = await import(
      "@/src/application/club/push/notify-club-content-push"
    ));
    ({ sendPendingPushDeliveries } = await import(
      "@/src/application/club/push/send-pending-push-deliveries"
    ));
    for (const id of userIds) {
      await prisma.appUser.create({ data: { id, email: `${id}@example.test`, name: "通知テスト" } });
    }
    await prisma.club.create({
      data: { id: clubA, name: "通知テストA", slug: `push-a-${clubA}`, planType: "STANDARD" },
    });
    await prisma.club.create({
      data: { id: clubB, name: "通知テストB", slug: `push-b-${clubB}`, planType: "STANDARD" },
    });
    const memberships: Array<[string, string, "OWNER" | "MEMBER" | "OFFICER", string]> = [
      [clubA, actorUser, "OWNER", "ACTIVE"],
      [clubA, memberUser, "MEMBER", "ACTIVE"],
      [clubA, officerUser, "OFFICER", "ACTIVE"],
      [clubB, clubBUser, "OWNER", "ACTIVE"],
    ];
    for (const [clubId, userId, role] of memberships) {
      await prisma.clubMembership.create({ data: { clubId, userId, role, status: "ACTIVE" } });
    }
    const subscriptions: Array<[string, string]> = [
      [subs.actor, actorUser],
      [subs.member1, memberUser],
      [subs.member2, memberUser],
      [subs.officer, officerUser],
      [subs.clubB, clubBUser],
    ];
    for (const [id, userId] of subscriptions) {
      await prisma.clubPushSubscription.create({
        data: { id, userId, endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, p256dh: "p", auth: "a" },
      });
    }
    await prisma.clubNotice.create({
      data: {
        id: noticeA,
        clubId: clubA,
        title: "秘密の題名A",
        content: "本文",
        status: "PUBLISHED",
        targetRoles: ["OWNER", "MEMBER"],
        firstPublishedAt: new Date(),
        readRequiredAt: new Date(),
      },
    });
    await prisma.clubEvent.create({
      data: {
        id: eventB,
        clubId: clubB,
        title: "別クラブの行事",
        genre: "PRACTICE",
        status: "PUBLISHED",
        targetRoles: ["OWNER"],
        startAt: new Date("2030-01-01T01:00:00Z"),
        firstPublishedAt: new Date(),
        readRequiredAt: new Date(),
      },
    });
  });

  afterEach(async () => {
    mocks.sendWebPush.mockReset();
    mocks.afterCallbacks.length = 0;
    await prisma.clubPushDelivery.deleteMany({ where: { clubId: { in: [clubA, clubB] } } });
    // 各テストで変更した前提を元に戻す。
    await prisma.clubNotice.update({
      where: { id: noticeA },
      data: { status: "PUBLISHED", targetRoles: ["OWNER", "MEMBER"] },
    });
    await prisma.clubMembership.updateMany({
      where: { clubId: clubA, userId: memberUser },
      data: { role: "MEMBER", status: "ACTIVE" },
    });
    await prisma.club.update({ where: { id: clubA }, data: { planType: "STANDARD" } });
    await prisma.clubEvent.update({ where: { id: eventB }, data: { targetRoles: ["OWNER"] } });
    await prisma.clubPushSubscription.update({ where: { id: subs.member1 }, data: { userId: memberUser } });
  });

  afterAll(async () => {
    await prisma.club.deleteMany({ where: { id: { in: [clubA, clubB] } } });
    await prisma.appUser.deleteMany({ where: { id: { in: userIds } } });
  });

  describe("送信待ちの作成", () => {
    it("公開対象の役割で、端末を登録している人の端末ごとに作り、操作者・対象外の役割・別クラブには作らない", async () => {
      const ids = await enqueueClubPushDeliveries({
        clubId: clubA,
        contentType: "NOTICE",
        contentId: noticeA,
        kind: "CREATED",
        targetRoles: ["OWNER", "MEMBER"],
        actorUserId: actorUser,
      });
      const rows = await prisma.clubPushDelivery.findMany({ where: { id: { in: ids } } });
      expect(rows.map((row) => row.subscriptionId).sort()).toEqual([subs.member1, subs.member2].sort());
      expect(rows.every((row) => row.clubId === clubA && row.noticeId === noticeA)).toBe(true);
      expect(rows.every((row) => row.kind === "NOTICE_CREATED" && row.status === "PENDING")).toBe(true);
      expect(new Set(rows.map((row) => row.operationId)).size).toBe(1);
    });

    it("他クラブの投稿IDを指定しても、送信待ちを作らない", async () => {
      const ids = await enqueueClubPushDeliveries({
        clubId: clubA,
        contentType: "EVENT",
        contentId: eventB,
        kind: "CREATED",
        targetRoles: ["OWNER", "MEMBER"],
        actorUserId: actorUser,
      });
      expect(ids).toEqual([]);
      expect(await prisma.clubPushDelivery.count({ where: { eventId: eventB } })).toBe(0);
    });

    it("スターターのクラブには作らない", async () => {
      await prisma.club.update({ where: { id: clubA }, data: { planType: "STARTER" } });
      const ids = await enqueueClubPushDeliveries({
        clubId: clubA,
        contentType: "NOTICE",
        contentId: noticeA,
        kind: "CREATED",
        targetRoles: ["OWNER", "MEMBER"],
        actorUserId: actorUser,
      });
      expect(ids).toEqual([]);
    });

    it("休部・役割変更後の利用者には作らない", async () => {
      await prisma.clubMembership.updateMany({
        where: { clubId: clubA, userId: memberUser },
        data: { status: "SUSPENDED" },
      });
      const ids = await enqueueClubPushDeliveries({
        clubId: clubA,
        contentType: "NOTICE",
        contentId: noticeA,
        kind: "CREATED",
        targetRoles: ["OWNER", "MEMBER"],
        actorUserId: actorUser,
      });
      expect(ids).toEqual([]);
    });
  });

  describe("重複防止とDB制約", () => {
    it("同じ操作・同じ端末の送信待ちは、2件目を作れない", async () => {
      const operationId = randomUUID();
      await createDelivery({ subscriptionId: subs.member1, userId: memberUser, operationId });
      await expect(
        createDelivery({ subscriptionId: subs.member1, userId: memberUser, operationId }),
      ).rejects.toThrow();
      expect(await prisma.clubPushDelivery.count({ where: { operationId } })).toBe(1);
    });

    it("イベントとお知らせの両方、またはどちらもない行は作れない", async () => {
      await expect(
        createDelivery({ subscriptionId: subs.member1, userId: memberUser, noticeId: noticeA, eventId: eventB }),
      ).rejects.toThrow();
      await expect(
        createDelivery({ subscriptionId: subs.member1, userId: memberUser, noticeId: null, eventId: null }),
      ).rejects.toThrow();
    });

    it("受信登録を削除すると、送信待ちも一緒に消える", async () => {
      const spare = randomUUID();
      await prisma.clubPushSubscription.create({
        data: { id: spare, userId: memberUser, endpoint: `https://fcm.googleapis.com/fcm/send/${spare}`, p256dh: "p", auth: "a" },
      });
      await createDelivery({ subscriptionId: spare, userId: memberUser });
      await prisma.clubPushSubscription.delete({ where: { id: spare } });
      expect(await prisma.clubPushDelivery.count({ where: { subscriptionId: spare } })).toBe(0);
    });
  });

  describe("送信・リース競合・再試行", () => {
    it("送信に成功するとSENTになり、固定文面・クラブ内の移動先で送る(題名は含まない)", async () => {
      mockSendOk();
      const row = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      await sendPendingPushDeliveries({ deliveryIds: [row.id], limit: 10 });
      const after = await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: row.id } });
      expect(after.status).toBe("SENT");
      expect(after.sentAt).not.toBeNull();
      expect(after.claimToken).toBeNull();
      expect(mocks.sendWebPush).toHaveBeenCalledTimes(1);
      const payload = mocks.sendWebPush.mock.calls[0][1];
      expect(payload.title).toBe("新しいお知らせが公開されました");
      expect(payload.url).toBe(`/club/push-a-${clubA}/notice/${noticeA}`);
      expect(JSON.stringify(payload)).not.toContain("秘密の題名A");
    });

    it("同じ送信待ちを2つのworkerが同時に処理しても、送信は1回だけ", async () => {
      mocks.sendWebPush.mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return { ok: true };
      });
      const row = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      await Promise.all([
        sendPendingPushDeliveries({ deliveryIds: [row.id], limit: 10 }),
        sendPendingPushDeliveries({ deliveryIds: [row.id], limit: 10 }),
        sendPendingPushDeliveries({ limit: 10 }),
      ]);
      expect(mocks.sendWebPush).toHaveBeenCalledTimes(1);
      expect((await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("SENT");
    });

    it("リースが切れた処理中の行は、再取得して送る。リース中の行は送らない", async () => {
      mockSendOk();
      const expired = await createDelivery({
        subscriptionId: subs.member1,
        userId: memberUser,
        status: "PROCESSING",
        leaseExpiresAt: new Date(Date.now() - 1000),
        attemptCount: 1,
      });
      const leased = await createDelivery({
        subscriptionId: subs.member2,
        userId: memberUser,
        status: "PROCESSING",
        leaseExpiresAt: new Date(Date.now() + 60_000),
        attemptCount: 1,
      });
      await sendPendingPushDeliveries({ limit: 10 });
      expect((await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: expired.id } })).status).toBe("SENT");
      expect((await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: leased.id } })).status).toBe("PROCESSING");
      expect(mocks.sendWebPush).toHaveBeenCalledTimes(1);
    });

    it("一時的な失敗は、登録を残したまま再試行待ちになり、時刻が来たら再送して成功する", async () => {
      mocks.sendWebPush.mockResolvedValue({ ok: false, statusCode: 503, configMissing: false });
      const row = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      await sendPendingPushDeliveries({ deliveryIds: [row.id], limit: 10 });
      const failed = await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: row.id } });
      expect(failed.status).toBe("PENDING");
      expect(failed.errorCode).toBe("HTTP_503");
      expect(failed.attemptCount).toBe(1);
      expect(failed.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
      expect(await prisma.clubPushSubscription.count({ where: { id: subs.member1 } })).toBe(1);

      // 時刻が来る前は、再送しない。
      mocks.sendWebPush.mockClear();
      await sendPendingPushDeliveries({ limit: 10 });
      expect(mocks.sendWebPush).not.toHaveBeenCalled();

      // 時刻が来たら、再送して成功する。
      await prisma.clubPushDelivery.update({ where: { id: row.id }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
      mockSendOk();
      await sendPendingPushDeliveries({ limit: 10 });
      const sent = await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: row.id } });
      expect(sent.status).toBe("SENT");
      expect(sent.attemptCount).toBe(2);
    });

    it("失敗が上限回数に達すると、FAILEDで終わり、それ以上送らない", async () => {
      mocks.sendWebPush.mockResolvedValue({ ok: false, statusCode: 500, configMissing: false });
      const row = await createDelivery({ subscriptionId: subs.member1, userId: memberUser, attemptCount: 4 });
      await sendPendingPushDeliveries({ deliveryIds: [row.id], limit: 10 });
      const done = await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: row.id } });
      expect(done.status).toBe("FAILED");
      expect(done.attemptCount).toBe(5);
      mocks.sendWebPush.mockClear();
      await sendPendingPushDeliveries({ limit: 10 });
      expect(mocks.sendWebPush).not.toHaveBeenCalled();
    });

    it("登録が失効(410)したら登録を削除し、再送しない行(400)はFAILEDにする", async () => {
      const gone = randomUUID();
      await prisma.clubPushSubscription.create({
        data: { id: gone, userId: memberUser, endpoint: `https://fcm.googleapis.com/fcm/send/${gone}`, p256dh: "p", auth: "a" },
      });
      const goneRow = await createDelivery({ subscriptionId: gone, userId: memberUser });
      mocks.sendWebPush.mockResolvedValue({ ok: false, statusCode: 410, configMissing: false });
      await sendPendingPushDeliveries({ deliveryIds: [goneRow.id], limit: 10 });
      expect(await prisma.clubPushSubscription.count({ where: { id: gone } })).toBe(0);

      const badRow = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      mocks.sendWebPush.mockResolvedValue({ ok: false, statusCode: 400, configMissing: false });
      await sendPendingPushDeliveries({ deliveryIds: [badRow.id], limit: 10 });
      const bad = await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: badRow.id } });
      expect(bad.status).toBe("FAILED");
      expect(await prisma.clubPushSubscription.count({ where: { id: subs.member1 } })).toBe(1);
    });
  });

  describe("送信直前の再確認(対象外へは送らない)", () => {
    /** 送らずにSKIPPEDになったことを確認する。 */
    async function expectSkipped(deliveryId: string) {
      await sendPendingPushDeliveries({ deliveryIds: [deliveryId], limit: 10 });
      const row = await prisma.clubPushDelivery.findUniqueOrThrow({ where: { id: deliveryId } });
      expect(row.status).toBe("SKIPPED");
      expect(mocks.sendWebPush).not.toHaveBeenCalled();
    }

    it("配信行のクラブと、対象コンテンツの所属クラブが違う場合は送らない", async () => {
      mockSendOk();
      // クラブBのイベントの公開対象にMEMBERを含め、クラブの不一致だけが送信を止める条件にする。
      await prisma.clubEvent.update({ where: { id: eventB }, data: { targetRoles: ["OWNER", "MEMBER"] } });
      // クラブAの配信行が、クラブBのイベントを指している(不整合な行)。
      const row = await createDelivery({
        subscriptionId: subs.member1,
        userId: memberUser,
        clubId: clubA,
        noticeId: null,
        eventId: eventB,
      });
      await expectSkipped(row.id);
    });

    it("配信行のuserIdと、受信登録の現在の持ち主が違う場合は送らない(アカウント切替)", async () => {
      mockSendOk();
      const row = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      // 同じ端末で別の利用者(役員)が登録し直し、持ち主が変わった。
      await prisma.clubPushSubscription.update({ where: { id: subs.member1 }, data: { userId: officerUser } });
      await expectSkipped(row.id);
    });

    it("所属が休部・退会になった場合は送らない", async () => {
      mockSendOk();
      const row = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      await prisma.clubMembership.updateMany({
        where: { clubId: clubA, userId: memberUser },
        data: { status: "WITHDRAWN" },
      });
      await expectSkipped(row.id);
    });

    it("役割が公開対象から外れた場合、または公開対象が変わった場合は送らない", async () => {
      mockSendOk();
      const roleChanged = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      await prisma.clubMembership.updateMany({
        where: { clubId: clubA, userId: memberUser },
        data: { role: "OFFICER" },
      });
      await expectSkipped(roleChanged.id);

      await prisma.clubMembership.updateMany({
        where: { clubId: clubA, userId: memberUser },
        data: { role: "MEMBER" },
      });
      const targetChanged = await createDelivery({ subscriptionId: subs.member2, userId: memberUser });
      await prisma.clubNotice.update({ where: { id: noticeA }, data: { targetRoles: ["OWNER"] } });
      await expectSkipped(targetChanged.id);
    });

    it("投稿が下書きに戻された場合・クラブがスターターになった場合は送らない", async () => {
      mockSendOk();
      const draft = await createDelivery({ subscriptionId: subs.member1, userId: memberUser });
      await prisma.clubNotice.update({ where: { id: noticeA }, data: { status: "DRAFT" } });
      await expectSkipped(draft.id);

      await prisma.clubNotice.update({ where: { id: noticeA }, data: { status: "PUBLISHED" } });
      const starter = await createDelivery({ subscriptionId: subs.member2, userId: memberUser });
      await prisma.club.update({ where: { id: clubA }, data: { planType: "STARTER" } });
      await expectSkipped(starter.id);
    });
  });

  describe("保存成功後の呼び出し", () => {
    it("送信待ちを作り、応答後の処理で送る。通知の失敗は例外にならない", async () => {
      mockSendOk();
      await notifyClubContentPush({
        clubId: clubA,
        contentType: "NOTICE",
        contentId: noticeA,
        kind: "UPDATED",
        targetRoles: ["OWNER", "MEMBER"],
        actorUserId: actorUser,
      });
      expect(await prisma.clubPushDelivery.count({ where: { noticeId: noticeA, status: "PENDING" } })).toBe(2);
      expect(mocks.afterCallbacks).toHaveLength(1);
      await mocks.afterCallbacks[0]();
      expect(await prisma.clubPushDelivery.count({ where: { noticeId: noticeA, status: "SENT" } })).toBe(2);
      expect(mocks.sendWebPush.mock.calls[0][1].title).toBe("お知らせが更新されました");

      // 存在しないクラブIDなど、通知側の失敗でも例外を投げない。
      await expect(
        notifyClubContentPush({
          clubId: "invalid",
          contentType: "NOTICE",
          contentId: noticeA,
          kind: "CREATED",
          targetRoles: ["OWNER"],
          actorUserId: actorUser,
        }),
      ).resolves.toBeUndefined();
    });
  });
});
