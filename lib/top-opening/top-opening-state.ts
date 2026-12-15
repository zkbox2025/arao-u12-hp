// lib/top-opening/top-opening-state.ts
// ロゴオープニングの定数と、「再生するか」を決める画面表示前のスクリプト(判定のルールは、この1か所だけ)

/** 最初に、ロゴを中央に大きく見せる時間(ミリ秒)。 */
export const TOP_OPENING_HOLD_MS = 2000;

/** 緑の覆いを消す時間(ミリ秒)。 */
export const TOP_OPENING_FADE_MS = 300;

/** ロゴの移動・縮小の時間(ミリ秒)。 */
export const TOP_OPENING_MOVE_MS = 900;

/** 演出全体の時間(ミリ秒)。中央での表示 + ロゴの移動 + 覆いを消す時間。 */
export const TOP_OPENING_TOTAL_MS = TOP_OPENING_HOLD_MS + TOP_OPENING_MOVE_MS + TOP_OPENING_FADE_MS;

/** 演出が終わった(または、中断した)ときに、windowへ送るイベント名。 */
export const TOP_OPENING_DONE_EVENT = "top-opening:done";

/** 覆いの要素を探すための印。 */
export const TOP_OPENING_SELECTOR = "[data-top-opening]";

/** ヘッダーのロゴ(到着先)を探すための印。 */
export const TOP_OPENING_TARGET_SELECTOR = "[data-header-logo] img";

/** 演出の状態(覆いの要素のdata-state)。再生中は playing、終了は done。 */
export const TOP_OPENING_PLAYING = "playing";
export const TOP_OPENING_DONE = "done";

/**
 * 「トップページのロゴオープニング演出を再生するか、スキップするか」を判定して要素に状態を書き込むスクリプト
 * 再生するときだけ、直前の覆いの要素に data-state="playing" を付ける。付けなければ、覆いは表示されない。
 *
 * 再生する: 新しいタブ・直接入力・外部リンクからの表示、リロード。
 * 再生しない: 履歴の戻る・進む、サイト内リンクからの表示(参照元が同じサイト)、
 *             # 付きの位置指定、トップページ以外、動きを減らす設定。
 * サイト内のページ移動(Next.jsの画面遷移)は、ページの読み込みではないので、このスクリプトが動かない。
 */
export const TOP_OPENING_DECISION_SCRIPT = `(function(){try{
var el=document.currentScript&&document.currentScript.previousElementSibling;
if(!el||!el.hasAttribute("data-top-opening"))return;
if(location.pathname!=="/explore"||location.hash)return;
if(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
var entries=performance.getEntriesByType?performance.getEntriesByType("navigation"):[];
var type=entries.length?entries[0].type:"navigate";
if(type==="back_forward"||type==="prerender")return;
if(type==="navigate"&&document.referrer){
try{if(new URL(document.referrer).origin===location.origin)return;}catch(e){}
}
try{history.scrollRestoration="manual";}catch(e){}
el.setAttribute("data-state","${TOP_OPENING_PLAYING}");
}catch(e){}})();`;


/**
 * ロゴオープニングを再生中かを返す(ブラウザー内で呼ぶ。再生しない場合・終了後は、false)。
 * メインビジュアルの自動切り替えや、本文のスクロールリビールが、オープニングの終了を待つために使う。
 * @returns 再生中ならtrue。
 */
export function isTopOpeningPlaying(): boolean {
  return document.querySelector(TOP_OPENING_SELECTOR)?.getAttribute("data-state") === TOP_OPENING_PLAYING;
}
