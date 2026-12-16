// lib/analytics/analytics-controller.test.ts
// GA4の制御(許可・拒否・撤回・除外・6か月・ページ遷移・重複防止・個人情報の混入)のテスト。実際のGoogleへは送らない

import { beforeEach, describe, expect, it } from "vitest"; // テストの関数

import {
  ANALYTICS_EXCLUDE_STORAGE_KEY, // 除外の保存キー
  createAnalyticsController, // 検証するGA4の制御
  type AnalyticsEnvironment, // ブラウザー機能の型
} from "@/lib/analytics/analytics-controller";
import {
  ANALYTICS_CONSENT_STORAGE_KEY, // 同意の保存キー
  serializeConsent, // 同意を保存する文字列にする関数
} from "@/lib/analytics/analytics-consent";

const MEASUREMENT_ID = "G-TEST123456"; // 架空の測定ID

/** テストで操作する、偽のブラウザー。 */
type Fake = {
  env: AnalyticsEnvironment; // 制御に渡す環境
  store: Map<string, string>; // 偽のローカルストレージ
  target: Record<string, unknown>; // 偽のwindow
  scripts: string[]; // 読み込もうとしたスクリプトのURL
  state: { hostname: string; search: string; referrer: string; now: Date; cookieClears: number };
};

/** 偽のブラウザーを作る。 */
function createFake(overrides: Partial<Fake["state"]> = {}): Fake {
  const store = new Map<string, string>(); // 偽のローカルストレージ
  const target: Record<string, unknown> = {}; // 偽のwindow
  const scripts: string[] = []; // 読み込んだスクリプト
  const state = {
    hostname: "example.test",
    search: "",
    referrer: "",
    now: new Date("2026-03-10T00:00:00.000Z"),
    cookieClears: 0,
    ...overrides,
  };
  const env: AnalyticsEnvironment = {
    config: { measurementId: MEASUREMENT_ID, allowedHosts: ["example.test"] },
    hostname: () => state.hostname,
    origin: () => `https://${state.hostname}`,
    search: () => state.search,
    referrer: () => state.referrer,
    now: () => state.now,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
      removeItem: (key) => void store.delete(key),
    },
    target,
    loadScript: (src) => void scripts.push(src),
    clearAnalyticsCookies: () => {
      state.cookieClears += 1;
    },
  };
  return { env, store, target, scripts, state };
}

/** dataLayerへ積まれた呼び出しを、配列にして返す。 */
function calls(target: Record<string, unknown>): unknown[][] {
  return ((target.dataLayer as ArrayLike<unknown>[] | undefined) ?? []).map((entry) => Array.from(entry));
}

/** 送られたpage_viewのパラメーターだけを返す。 */
function pageViews(target: Record<string, unknown>): Record<string, string>[] {
  return calls(target)
    .filter((call) => call[0] === "event" && call[1] === "page_view")
    .map((call) => call[2] as Record<string, string>);
}

let fake: Fake;

beforeEach(() => {
  fake = createFake();
});

describe("同意前(未選択・拒否)", () => {
  it("未選択では、スクリプトも計測通信も発生しない", () => {
    const controller = createAnalyticsController(fake.env);
    controller.pageChanged("/explore");
    expect(fake.scripts).toEqual([]);
    expect(calls(fake.target)).toEqual([]);
    expect(controller.getStatus()).toBe("unset");
  });

  it("拒否すると、読み込まず、解析用Cookieを削除し、以後も送らない", () => {
    const controller = createAnalyticsController(fake.env);
    controller.pageChanged("/explore");
    controller.setConsent("denied");
    controller.pageChanged("/about");
    expect(fake.scripts).toEqual([]);
    expect(pageViews(fake.target)).toEqual([]);
    expect(fake.state.cookieClears).toBe(1);
    expect(controller.getStatus()).toBe("denied");
  });

  it("拒否のあとで許可しても、過去のページを遡って送らない(許可した時点の現在ページだけ)", () => {
    const controller = createAnalyticsController(fake.env);
    controller.pageChanged("/explore");
    controller.pageChanged("/about");
    controller.setConsent("denied");
    controller.pageChanged("/faq");
    controller.setConsent("granted");
    expect(pageViews(fake.target).map((view) => view.page_location)).toEqual(["https://example.test/faq"]);
  });
});

describe("許可", () => {
  it("同意した時点の現在ページを1回だけ送り、スクリプトを1回だけ読み込む", () => {
    const controller = createAnalyticsController(fake.env);
    controller.pageChanged("/explore");
    controller.setConsent("granted");
    expect(fake.scripts).toEqual([`https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`]);
    expect(pageViews(fake.target)).toEqual([
      {
        page_location: "https://example.test/explore",
        page_title: "トップページ",
        page_referrer: "",
      },
    ]);
  });

  it("設定は、page_viewを自動送信せず、広告・Googleシグナルを使わない", () => {
    const controller = createAnalyticsController(fake.env);
    controller.pageChanged("/explore");
    controller.setConsent("granted");
    const config = calls(fake.target).find((call) => call[0] === "config");
    expect(config?.[1]).toBe(MEASUREMENT_ID);
    expect(config?.[2]).toMatchObject({
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    const consent = calls(fake.target).find((call) => call[0] === "consent" && call[1] === "default");
    expect(consent?.[2]).toMatchObject({
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    expect(JSON.stringify(calls(fake.target))).not.toContain("user_id");
  });

  it("許可済みで読み込み直すと、初回表示で1回送る", () => {
    fake.store.set(ANALYTICS_CONSENT_STORAGE_KEY, serializeConsent("granted", fake.state.now));
    const controller = createAnalyticsController(fake.env);
    controller.pageChanged("/explore");
    expect(pageViews(fake.target)).toHaveLength(1);
  });

  it("同じパスの再通知(再描画・二重実行)では、増えない", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    controller.pageChanged("/explore");
    controller.pageChanged("/explore");
    expect(pageViews(fake.target)).toHaveLength(1);
  });

  it("ページ遷移ごとに1回、直前の安全なURLを参照元にする", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    controller.pageChanged("/about");
    controller.pageChanged("/faq");
    expect(pageViews(fake.target).map((view) => [view.page_location, view.page_referrer])).toEqual([
      ["https://example.test/explore", ""],
      ["https://example.test/about", "https://example.test/explore"],
      ["https://example.test/faq", "https://example.test/about"],
    ]);
  });

  it("戻る・進むでも、遷移のたびに1回ずつ", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    controller.pageChanged("/about");
    controller.pageChanged("/explore"); // 戻る
    controller.pageChanged("/about"); // 進む
    expect(pageViews(fake.target)).toHaveLength(4);
  });

  it("外部の参照元は、オリジンだけ(最初の表示)", () => {
    fake.state.referrer = "https://www.google.com/search?q=SECRET_QUERY";
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    expect(pageViews(fake.target)[0].page_referrer).toBe("https://www.google.com/");
    expect(JSON.stringify(calls(fake.target))).not.toContain("SECRET_QUERY");
  });

  it("移動後は、最初の外部の参照元を、再び使わない", () => {
    fake.state.referrer = "https://www.google.com/";
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/contact"); // 対象外のページ
    controller.pageChanged("/explore"); // 対象外のページから戻る
    expect(pageViews(fake.target)[0].page_referrer).toBe("");
  });
});

describe("UTM・個人情報の混入防止", () => {
  it("承認済みのUTMだけ送り、トークン・メール・ハッシュ・自由文を送らない", () => {
    fake.state.search =
      "?token=SECRET_TOKEN&email=secret%40example.test&name=SECRET_NAME&utm_source=instagram&utm_medium=social&utm_campaign=recruitment&utm_content=bio";
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    const sent = JSON.stringify(calls(fake.target));
    expect(pageViews(fake.target)[0].page_location).toBe(
      "https://example.test/explore?utm_source=instagram&utm_medium=social&utm_campaign=recruitment&utm_content=bio",
    );
    for (const secret of ["SECRET_TOKEN", "secret", "SECRET_NAME", "token=", "email="]) {
      expect(sent).not.toContain(secret);
    }
  });

  it("承認外のUTMは送らない", () => {
    fake.state.search = "?utm_source=evil&utm_medium=social&utm_campaign=recruitment&utm_content=bio";
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    expect(pageViews(fake.target)[0].page_location).toBe("https://example.test/explore");
  });

  it("お知らせ詳細は、IDを送らず固定のパス・ページ名にする", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/notice/ckSECRETID123");
    expect(pageViews(fake.target)[0]).toMatchObject({
      page_location: "https://example.test/notice/detail",
      page_title: "練習スケジュール変更(詳細)",
    });
    expect(JSON.stringify(calls(fake.target))).not.toContain("SECRETID123");
  });
});

describe("対象外ページ・公開と対象外の往復", () => {
  it.each(["/contact", "/session-application", "/admin/login", "/club-login", "/club/arao/account"])(
    "%s では、送らず、タグを止める",
    (path) => {
      const controller = createAnalyticsController(fake.env);
      controller.setConsent("granted");
      controller.pageChanged("/explore");
      controller.pageChanged(path);
      expect(pageViews(fake.target)).toHaveLength(1);
      expect(fake.target[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
    },
  );

  it("公開→対象外→公開で、対象外では止まり、戻ると再び1回送る", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    controller.pageChanged("/contact");
    expect(fake.target[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
    controller.pageChanged("/explore");
    expect(fake.target[`ga-disable-${MEASUREMENT_ID}`]).toBe(false);
    expect(pageViews(fake.target)).toHaveLength(2);
    expect(fake.scripts).toHaveLength(1);
  });

  it("画面を離れる(suspend)と、読み込み済みのタグも止まる", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    controller.suspend();
    expect(fake.target[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
  });
});

describe("撤回", () => {
  it("許可後に拒否すると、以後送らず、停止フラグと解析用Cookieの削除を行う", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    controller.setConsent("denied");
    controller.pageChanged("/about");
    expect(pageViews(fake.target)).toHaveLength(1);
    expect(fake.target[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
    expect(fake.state.cookieClears).toBe(1);
    expect(calls(fake.target).some((call) => call[0] === "consent" && call[1] === "update")).toBe(true);
  });
});

describe("6か月の再確認", () => {
  it("6か月を過ぎると未選択に戻り、再確認まで送らない", () => {
    fake.store.set(ANALYTICS_CONSENT_STORAGE_KEY, serializeConsent("granted", fake.state.now));
    fake.state.now = new Date("2026-09-10T00:00:00.000Z");
    const controller = createAnalyticsController(fake.env);
    controller.pageChanged("/explore");
    expect(controller.getStatus()).toBe("unset");
    expect(pageViews(fake.target)).toEqual([]);
    expect(fake.scripts).toEqual([]);
  });
});

describe("テスト端末の除外・設定不足・環境", () => {
  it("?analytics_exclude=on で除外し、許可済みでも送らない。offで解除する", () => {
    fake.store.set(ANALYTICS_CONSENT_STORAGE_KEY, serializeConsent("granted", fake.state.now));
    fake.state.search = "?analytics_exclude=on";
    const controller = createAnalyticsController(fake.env);
    expect(controller.applyExclusionQuery()).toBe(true);
    expect(fake.store.get(ANALYTICS_EXCLUDE_STORAGE_KEY)).toBe("1");
    expect(controller.isEligible()).toBe(false);
    controller.pageChanged("/explore");
    expect(pageViews(fake.target)).toEqual([]);
    expect(fake.scripts).toEqual([]);

    fake.state.search = "?analytics_exclude=off";
    expect(controller.applyExclusionQuery()).toBe(true);
    expect(fake.store.has(ANALYTICS_EXCLUDE_STORAGE_KEY)).toBe(false);
    expect(controller.isEligible()).toBe(true);
  });

  it("除外の切り替えのクエリがなければ、何もしない", () => {
    const controller = createAnalyticsController(fake.env);
    expect(controller.applyExclusionQuery()).toBe(false);
  });

  it("除外を有効にした時点で、読み込み済みなら止める", () => {
    const controller = createAnalyticsController(fake.env);
    controller.setConsent("granted");
    controller.pageChanged("/explore");
    fake.state.search = "?analytics_exclude=on";
    controller.applyExclusionQuery();
    expect(fake.target[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
  });

  it.each(["localhost", "192.168.210.188", "abc.trycloudflare.com", "other.test"])(
    "許可しないホスト %s では、許可済みでも読み込まない",
    (hostname) => {
      fake = createFake({ hostname });
      fake.store.set(ANALYTICS_CONSENT_STORAGE_KEY, serializeConsent("granted", fake.state.now));
      const controller = createAnalyticsController(fake.env);
      controller.pageChanged("/explore");
      expect(controller.isEligible()).toBe(false);
      expect(fake.scripts).toEqual([]);
      expect(pageViews(fake.target)).toEqual([]);
    },
  );

  it("ストレージが使えなくても、例外にせず、そのページの表示中だけ選択を保持する", () => {
    fake.env.storage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    const controller = createAnalyticsController(fake.env);
    expect(() => controller.setConsent("granted")).not.toThrow();
    controller.pageChanged("/explore");
    expect(controller.getStatus()).toBe("granted");
  });
});

describe("購読", () => {
  it("同意・除外の変化を購読先へ知らせ、解除後は知らせない", () => {
    const controller = createAnalyticsController(fake.env);
    let count = 0; // 通知された回数
    const unsubscribe = controller.subscribe(() => {
      count += 1;
    });
    controller.setConsent("denied");
    expect(count).toBe(1);
    unsubscribe();
    controller.setConsent("granted");
    expect(count).toBe(1);
  });
});
