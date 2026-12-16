// scripts/verify-public-analytics.mjs
// 公開HPのGA4計測を、実際のChromiumで確認する手動検証スクリプト。
// Google側(gtag.js・計測の送信先)は、すべて偽物に差し替える。Googleへは、1件も送らない。
//
// 使い方(docs/runbooks/public-analytics.md の「テスト手順」を参照):
//   1. 計測が有効な設定で、アプリを本番ビルドして起動する(VERCEL_ENV=production、
//      ANALYTICS_GA4_ENABLED=true、ANALYTICS_GA4_MEASUREMENT_ID=G-TEST123456、
//      ANALYTICS_ALLOWED_HOSTS=analytics-test.example)。
//   2. 計測が無効な設定のアプリを、別のポートで起動する(任意。第2引数)。
//   3. node scripts/verify-public-analytics.mjs <有効なポート> [無効なポート]
//
// analytics-test.example は、Chromiumの起動オプションで、127.0.0.1へ向ける(DNS・hostsは変更しない)。

import { chromium } from "@playwright/test"; // ブラウザーの自動操作(既存の依存)

const enabledPort = process.argv[2]; // 計測が有効なアプリのポート
const disabledPort = process.argv[3]; // 計測が無効なアプリのポート(任意)
const TEST_HOST = "analytics-test.example"; // 許可ホストとして使う、架空のホスト名
const MEASUREMENT_ID = "G-TEST123456"; // 架空の測定ID
const SECRET = "SECRET_DUMMY_VALUE_12345"; // 通信に含まれてはいけない、ダミーの機密文字列

if (!enabledPort) {
  console.error("使い方: node scripts/verify-public-analytics.mjs <有効なポート> [無効なポート]");
  process.exit(2);
}

/** 偽のgtag.js。dataLayerを処理し、停止フラグ(ga-disable-ID)を守り、偽の送信先へ1件ずつ送る。 */
const FAKE_GTAG = `(function(){
var id=new URL(document.currentScript.src).searchParams.get("id");
var shared={};
function handle(args){
  var kind=args[0];
  if(kind==="set"&&args[1]&&typeof args[1]==="object"){Object.assign(shared,args[1]);return;}
  if(kind!=="event"){return;}
  if(window["ga-disable-"+id]===true){return;}
  var params=Object.assign({},shared,args[2]||{});
  fetch("https://www.google-analytics.com/mock/collect",{method:"POST",mode:"no-cors",keepalive:true,
    body:JSON.stringify({id:id,event:args[1],params:params})});
}
var layer=window.dataLayer=window.dataLayer||[];
for(var i=0;i<layer.length;i++){handle(Array.prototype.slice.call(layer[i]));}
var originalPush=layer.push.bind(layer);
layer.push=function(){for(var j=0;j<arguments.length;j++){handle(Array.prototype.slice.call(arguments[j]));}return originalPush.apply(null,arguments);};
})();`;

let failures = 0; // 失敗した確認の数
const results = []; // 確認の結果

/** 1つの確認結果を記録する。 */
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) {
    failures += 1;
  }
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  → ${detail}`}`);
}

/** 条件が成り立つまで、短い間隔で待つ(最大 timeout ミリ秒)。 */
async function waitUntil(predicate, timeout = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await predicate()) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return predicate();
}

/** 少し待って、「送られない」ことを確かめるための待機。 */
const settle = (ms = 700) => new Promise((resolve) => setTimeout(resolve, ms));

/** ブラウザーの文脈に、Googleの偽物とリクエストの記録を設定する。 */
async function setupContext(browser, { abortGtag = false, viewport } = {}) {
  const context = await browser.newContext({
    viewport: viewport ?? { width: 1280, height: 800 },
    serviceWorkers: "block",
  });
  const log = { scripts: 0, events: [], googleRequests: [], pageErrors: [] }; // 記録

  await context.route(/^https?:\/\/(www\.)?googletagmanager\.com\//, async (route) => {
    log.googleRequests.push(route.request().url());
    log.scripts += 1;
    if (abortGtag) {
      await route.abort();
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/javascript", body: FAKE_GTAG });
  });
  await context.route(/^https?:\/\/([a-z0-9-]+\.)*(google-analytics|doubleclick|analytics\.google)\.[a-z.]+\//, async (route) => {
    const request = route.request();
    log.googleRequests.push(request.url() + " " + (request.postData() ?? ""));
    if (request.url().endsWith("/mock/collect")) {
      log.events.push(JSON.parse(request.postData() ?? "{}"));
    }
    await route.fulfill({ status: 204, body: "" });
  });

  const page = await context.newPage();
  page.on("pageerror", (error) => log.pageErrors.push(String(error)));
  return { context, page, log };
}

/** ロゴオープニングが終わる(または再生しない)まで待つ。 */
async function waitOpening(page) {
  await page.waitForFunction(() => {
    const overlay = document.querySelector("[data-top-opening]");
    return !overlay || overlay.getAttribute("data-state") !== "playing";
  }, undefined, { timeout: 12000 });
}

/** 現在のパス(クエリ・ハッシュを除く)が、指定のパスで始まるまで待つ。 */
async function waitPath(page, prefix) {
  await page.waitForFunction((value) => window.location.pathname.startsWith(value), prefix, { timeout: 15000 });
}

/** 同意の表示(バナー)の場所。 */
const banner = (page) => page.getByRole("region", { name: "アクセス解析について" });

/** page_viewだけを取り出す。 */
const pageViews = (log) => log.events.filter((event) => event.event === "page_view");

/** ヘッダーのメニューから、リンクを開く(画面遷移)。 */
async function gotoViaMenu(page, label) {
  await page.getByRole("button", { name: "メニューを開く" }).click();
  await page.getByRole("link", { name: label, exact: true }).first().click();
}

/** 保存された同意を、直接書き込む(期限切れなどの検証用)。 */
async function setConsentRecord(page, choice, decidedAt) {
  await page.evaluate(
    ([c, d]) => localStorage.setItem("arao-analytics-consent", JSON.stringify({ v: 1, choice: c, decidedAt: d })),
    [choice, decidedAt],
  );
}

const base = (port) => `http://${TEST_HOST}:${port}`; // 検証用ホストのURL

const browser = await chromium.launch({
  args: [`--host-resolver-rules=MAP ${TEST_HOST} 127.0.0.1`],
});

try {
  // ---- A: 未選択 ---------------------------------------------------------
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(enabledPort)}/explore`);
    const openingState = await page.locator("[data-top-opening]").getAttribute("data-state"); // 演出の状態
    const duringOpening = await banner(page).isVisible(); // 演出中に、同意の表示が出ているか
    await waitOpening(page);
    await banner(page).waitFor({ state: "visible", timeout: 5000 });
    check("A1 ロゴ演出の再生中は、同意の表示を出さない", openingState === "playing" && duringOpening === false, `state=${openingState} visible=${duringOpening}`);
    check("A2 未選択: 同意の表示が出る", await banner(page).isVisible());
    await settle();
    check("A3 未選択: gtag.jsを読み込まない・計測通信なし", log.scripts === 0 && log.googleRequests.length === 0, JSON.stringify(log.googleRequests));
    const html = await page.content();
    check("A4 未選択: 文書にGoogleタグのスクリプトがない", !html.includes("googletagmanager.com"));
    check("A5 未選択: 解析用Cookieがない", !(await context.cookies()).some((cookie) => /^_ga|^_gid/.test(cookie.name)));
    const sameStyle = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll("section[aria-labelledby=analytics-consent-title] button")];
      return buttons.slice(0, 2).map((button) => button.className);
    });
    check("A6 許可と拒否のボタンが、同じ見た目", sameStyle.length === 2 && sameStyle[0] === sameStyle[1]);
    await page.getByRole("button", { name: "メニューを開く" }).click();
    check("A7 同意の表示が出ていても、メニューを開ける", await page.getByRole("link", { name: "チーム紹介", exact: true }).first().isVisible());
    check("A8 ページエラーなし", log.pageErrors.length === 0, log.pageErrors.join("|"));
    await context.close();
  }

  // ---- B: 拒否 -----------------------------------------------------------
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(enabledPort)}/explore`);
    await waitOpening(page);
    await banner(page).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "許可しない" }).click();
    check("B1 拒否: 表示が閉じる", await banner(page).isHidden());
    await gotoViaMenu(page, "チーム紹介");
    await waitPath(page, "/about");
    await settle();
    check("B2 拒否: 読み込み・送信なし", log.scripts === 0 && log.googleRequests.length === 0);
    await page.reload();
    await settle();
    check("B3 拒否: 再読み込みでも、表示も通信もなし", (await banner(page).isHidden()) && log.googleRequests.length === 0);
    check("B4 拒否: フッターに設定ボタンがある", await page.getByRole("button", { name: "アクセス解析の設定" }).isVisible());
    await context.close();
  }

  // ---- C: 許可・遷移・重複防止 -----------------------------------------------
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(enabledPort)}/explore?token=${SECRET}`);
    await waitOpening(page);
    await banner(page).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "許可する" }).click();
    await waitUntil(() => pageViews(log).length >= 1);
    await settle();
    check("C1 許可した時点の現在ページで、page_viewが1回", pageViews(log).length === 1, String(pageViews(log).length));
    check("C2 gtag.jsを1回だけ読み込む", log.scripts === 1);
    const first = pageViews(log)[0]?.params ?? {};
    check("C3 page_locationにクエリ(ダミー機密)がない", first.page_location === `${base(enabledPort)}/explore`, first.page_location);
    check("C4 page_titleは固定の値", first.page_title === "トップページ", first.page_title);
    check("C5 測定IDが設定どおり", pageViews(log)[0]?.id === MEASUREMENT_ID);

    await page.getByRole("button", { name: "メニューを開く" }).click();
    await settle();
    await page.keyboard.press("Escape");
    check("C6 メニューの開閉では増えない", pageViews(log).length === 1);

    await page.evaluate(() => window.scrollTo(0, 1200));
    await settle(400);
    check("C8 スクロールでは増えない", pageViews(log).length === 1);

    await page.getByRole("link", { name: "クラブ規約" }).first().click();
    await waitPath(page, "/term");
    await waitUntil(() => pageViews(log).length >= 2);
    check("C9 画面遷移(/term)で1回増える", pageViews(log).length === 2, String(pageViews(log).length));
    check("C10 参照元は、直前の安全なURL", pageViews(log)[1]?.params.page_referrer === `${base(enabledPort)}/explore`, pageViews(log)[1]?.params.page_referrer);

    await page.goBack();
    await waitPath(page, "/explore");
    await waitUntil(() => pageViews(log).length >= 3);
    check("C11 戻るで1回増える", pageViews(log).length === 3, String(pageViews(log).length));
    await page.goForward();
    await waitPath(page, "/term");
    await waitUntil(() => pageViews(log).length >= 4);
    await settle();
    check("C12 進むで1回増える(合計4回)", pageViews(log).length === 4, String(pageViews(log).length));
    check("C13 gtag.jsは、遷移しても再読み込みしない", log.scripts === 1);

    // 対象外のページ(お問い合わせ・管理)を往復
    await gotoViaMenu(page, "お問い合わせ");
    await waitPath(page, "/contact");
    await settle();
    check("C14 対象外のページ(/contact)では送らない", pageViews(log).length === 4);
    await page.getByRole("link", { name: "管理者ログイン" }).click();
    await waitPath(page, "/admin/login");
    await settle();
    check("C15 管理画面へ移っても送らない", pageViews(log).length === 4);
    await page.goBack();
    await waitPath(page, "/contact");
    await page.goBack();
    await waitPath(page, "/term");
    await waitUntil(() => pageViews(log).length >= 5);
    check("C16 公開ページへ戻ると、再び1回送る(合計5回)", pageViews(log).length === 5, String(pageViews(log).length));

    const allSent = JSON.stringify(log.events) + log.googleRequests.join("\n");
    check("C17 通信にダミーの機密文字列が含まれない", !allSent.includes(SECRET));
    check("C18 ページエラーなし", log.pageErrors.length === 0, log.pageErrors.join("|"));

    // 撤回
    await context.addCookies([
      { name: "_ga", value: "GA1.1.1.1", url: `${base(enabledPort)}/` },
      { name: "_ga_TEST123456", value: "GS2.1.x", url: `${base(enabledPort)}/` },
      { name: "sb-test-auth-token", value: "AUTH_COOKIE", url: `${base(enabledPort)}/` },
    ]);
    await page.getByRole("button", { name: "アクセス解析の設定" }).click();
    check("C19 フッターから設定を開ける(現在: 許可)", await banner(page).getByText("現在: 許可しています").isVisible());
    await page.getByRole("button", { name: "許可しない" }).click();
    const afterRevoke = pageViews(log).length;
    await gotoViaMenu(page, "チーム紹介");
    await waitPath(page, "/about");
    await settle();
    check("C20 撤回後は、遷移しても送らない", pageViews(log).length === afterRevoke);
    const cookieNames = (await context.cookies()).map((cookie) => cookie.name);
    check("C21 撤回で解析用Cookieを削除する", !cookieNames.some((name) => /^_ga/.test(name)), cookieNames.join(","));
    check("C22 認証Cookieには触らない", cookieNames.includes("sb-test-auth-token"));
    await context.close();
  }

  // ---- C2: ページ内アンカー(アンカーで履歴が増えたあとの「戻る」は、アプリ既存の挙動が不安定なため、別に確認する) ----
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(enabledPort)}/explore`);
    await setConsentRecord(page, "granted", new Date().toISOString());
    await page.reload();
    await waitUntil(() => pageViews(log).length >= 1);
    await page.locator('a[href="#about-summary"]').first().click();
    await settle();
    check("C7 ページ内アンカー(トップのメニュー)では増えない", pageViews(log).length === 1, String(pageViews(log).length));
    await context.close();
  }

  // ---- D: 6か月の再確認 -----------------------------------------------------
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(enabledPort)}/about`);
    await setConsentRecord(page, "granted", new Date(Date.now() - 200 * 24 * 3600 * 1000).toISOString());
    await page.reload();
    await banner(page).waitFor({ state: "visible", timeout: 5000 });
    await settle();
    check("D1 6か月を過ぎた許可は、再確認する(表示が出て、送らない)", log.googleRequests.length === 0);
    await setConsentRecord(page, "granted", new Date(Date.now() - 100 * 24 * 3600 * 1000).toISOString());
    await page.reload();
    await waitUntil(() => pageViews(log).length >= 1);
    check("D2 6か月以内の許可は有効(再読み込みで1回送る)", pageViews(log).length === 1 && (await banner(page).isHidden()));
    await context.close();
  }

  // ---- E: テスト端末の除外 ---------------------------------------------------
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(enabledPort)}/about`);
    await setConsentRecord(page, "granted", new Date().toISOString());
    await page.goto(`${base(enabledPort)}/about?analytics_exclude=on`);
    await settle(1200);
    check("E1 除外: 切り替えのクエリがURLから消える", !page.url().includes("analytics_exclude"), page.url());
    check("E2 除外: 許可済みでも、読み込み・送信なし", log.googleRequests.length === 0);
    check("E3 除外: 同意の表示・設定ボタンを出さない", (await banner(page).isHidden()) && (await page.getByRole("button", { name: "アクセス解析の設定" }).count()) === 0);
    await page.goto(`${base(enabledPort)}/term`);
    await settle();
    check("E4 除外は、次の表示でも続く", log.googleRequests.length === 0);
    await page.goto(`${base(enabledPort)}/about?analytics_exclude=off`);
    await waitUntil(() => pageViews(log).length >= 1);
    check("E5 除外を解除すると、許可済みの計測が再開する", pageViews(log).length === 1);
    await context.close();
  }

  // ---- F: UTM ---------------------------------------------------------------
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(enabledPort)}/`);
    await page.evaluate(() => localStorage.setItem("arao-analytics-consent", JSON.stringify({ v: 1, choice: "granted", decidedAt: new Date().toISOString() })));
    const utm = "utm_source=instagram&utm_medium=social&utm_campaign=recruitment&utm_content=bio";
    await page.goto(`${base(enabledPort)}/?${utm}&token=${SECRET}&email=${SECRET}%40example.test`);
    await waitPath(page, "/explore");
    await waitUntil(() => pageViews(log).length >= 1);
    check("F1 / から /explore へ転送しても、承認済みのUTMが残る", page.url() === `${base(enabledPort)}/explore?${utm}`, page.url());
    check("F2 page_locationは、承認済みUTMだけ", pageViews(log)[0]?.params.page_location === `${base(enabledPort)}/explore?${utm}`, pageViews(log)[0]?.params.page_location);
    check("F3 通信にダミーの機密文字列が含まれない", !(JSON.stringify(log.events) + log.googleRequests.join("")).includes(SECRET));

    await page.goto(`${base(enabledPort)}/?utm_source=evil&utm_medium=x&utm_campaign=y&utm_content=z`);
    await waitPath(page, "/explore");
    check("F4 承認外のUTMは、転送先に残さない", page.url() === `${base(enabledPort)}/explore`, page.url());
    await context.close();
  }

  // ---- G: 許可しないホスト ------------------------------------------------------
  {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`http://localhost:${enabledPort}/explore`);
    await page.evaluate(() => localStorage.setItem("arao-analytics-consent", JSON.stringify({ v: 1, choice: "granted", decidedAt: new Date().toISOString() })));
    await page.reload();
    await waitOpening(page);
    await settle(1000);
    check("G1 localhostでは、同意の表示・設定ボタンを出さず、送らない", (await banner(page).isHidden()) && (await page.getByRole("button", { name: "アクセス解析の設定" }).count()) === 0 && log.googleRequests.length === 0);
    await context.close();
  }

  // ---- H: 読み込みの失敗 ---------------------------------------------------------
  {
    const { context, page, log } = await setupContext(browser, { abortGtag: true });
    await page.goto(`${base(enabledPort)}/explore`);
    await waitOpening(page);
    await banner(page).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "許可する" }).click();
    await settle();
    await gotoViaMenu(page, "チーム紹介");
    await waitPath(page, "/about");
    check("H1 gtag.jsの読み込みに失敗しても、ページ遷移・メニューは動く", (await page.getByRole("heading").first().isVisible()) && log.pageErrors.length === 0, log.pageErrors.join("|"));
    await context.close();
  }

  // ---- I: スマホの表示 -------------------------------------------------------------
  {
    const { context, page } = await setupContext(browser, { viewport: { width: 390, height: 844 } });
    await page.goto(`${base(enabledPort)}/explore`);
    await waitOpening(page);
    await banner(page).waitFor({ state: "visible" });
    const box = await banner(page).boundingBox();
    check("I1 スマホで、同意の表示が画面内に収まる", !!box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844, JSON.stringify(box));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check("I2 スマホで、横にはみ出さない", overflow === false);
    if (process.env.ANALYTICS_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.ANALYTICS_SCREENSHOT_DIR}/banner-mobile.png` });
    }
    await context.close();
  }

  // ---- J: 計測が無効な設定 --------------------------------------------------------
  if (disabledPort) {
    const { context, page, log } = await setupContext(browser);
    await page.goto(`${base(disabledPort)}/explore`);
    await waitOpening(page);
    await page.evaluate(() => localStorage.setItem("arao-analytics-consent", JSON.stringify({ v: 1, choice: "granted", decidedAt: new Date().toISOString() })));
    await page.reload();
    await waitOpening(page);
    await settle(1000);
    const html = await page.content();
    check("J1 無効な設定では、同意の表示・設定ボタン・タグがなく、送らない", (await banner(page).isHidden()) && (await page.getByRole("button", { name: "アクセス解析の設定" }).count()) === 0 && !html.includes("googletagmanager") && log.googleRequests.length === 0);
    await context.close();
  } else {
    console.log("SKIP  J1 無効な設定の確認(第2引数のポートが未指定)");
  }
} finally {
  await browser.close();
}

console.log(`\n合計 ${results.length} 件 / 失敗 ${failures} 件`);
process.exit(failures === 0 ? 0 : 1);
