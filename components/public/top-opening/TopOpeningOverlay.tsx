// components/public/top-opening/TopOpeningOverlay.tsx
// ロゴオープニングの演出本体。緑の覆いの中央のロゴが、上へ動きながら縮み、ヘッダーのロゴの位置に収まる。

"use client";

import Image from "next/image"; // ロゴ画像のComponent
import { useEffect, useRef, type CSSProperties } from "react";

import {
  TOP_OPENING_DONE, // 演出の状態: 終了
  TOP_OPENING_DONE_EVENT, // 演出の終了を知らせるイベント名
  TOP_OPENING_FADE_MS, // 覆いを消す時間
  TOP_OPENING_HOLD_MS, // 中央に大きく見せる時間
  TOP_OPENING_MOVE_MS, // ロゴの移動・縮小の時間
  TOP_OPENING_PLAYING, // 演出の状態: 再生中
  TOP_OPENING_TOTAL_MS, // 演出全体の時間
  TOP_OPENING_TARGET_SELECTOR, // ヘッダーのロゴを探す印
} from "@/lib/top-opening/top-opening-state";

/** 再生中に止める、スクロールのキー。 */
const SCROLL_KEYS = new Set([" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"]);

/**
 * 覆い・ロゴの演出(中央で約2秒 → ヘッダーへ移動 → 覆いを消す)。判定スクリプトが再生すると決めたとき(data-state="playing")だけ動く。
 * @returns 覆いの要素(再生しないときは、CSSで非表示)。
 */
export function TopOpeningOverlay() {
  const rootRef = useRef<HTMLDivElement>(null); // 覆いの要素
  const logoRef = useRef<HTMLDivElement>(null); // 動かすロゴ

  useEffect(() => { // 画面表示後に、演出を始めるhook
    const root = rootRef.current;
    const logo = logoRef.current;
    if (!root || !logo || root.dataset.state !== TOP_OPENING_PLAYING) {
      return undefined; // 再生しない(判定スクリプトが、再生を決めなかった)
    }

    const headerLogo = document.querySelector<HTMLElement>(TOP_OPENING_TARGET_SELECTOR); // 到着先のヘッダーのロゴ
    const animations: Animation[] = []; // 動いているアニメーション(中断時に止める)
    let fadeTimer: number | undefined; // 覆いを消し始めるタイマー
    let finished = false; // 終了処理を済ませたか

    /** 再生中は、スクロールさせない(レイアウトを変えないよう、イベントで止める)。 */
    function blockScroll(event: Event) { // スクロールの禁止関数
      event.preventDefault();
    }
    /** 再生中は、スクロールのキーを止める(Tabなどは止めない)。 */
    function blockScrollKey(event: KeyboardEvent) { // キー入力の禁止関数
      if (SCROLL_KEYS.has(event.key)) {
        event.preventDefault();
      }
    }
    window.addEventListener("wheel", blockScroll, { passive: false }); // イベント登録メソッド
    window.addEventListener("touchmove", blockScroll, { passive: false });
    window.addEventListener("keydown", blockScrollKey);

    /** 後始末(終了・中断・画面を離れるときに、必ず呼ぶ)。 */
    function release() { // 解除の処理関数
      window.clearTimeout(fadeTimer); // タイマーの解除
      animations.forEach((animation) => animation.cancel()); // アニメーションの停止
      window.removeEventListener("wheel", blockScroll);
      window.removeEventListener("touchmove", blockScroll);
      window.removeEventListener("keydown", blockScrollKey);
      try {
        history.scrollRestoration = "auto"; // スクロール復元を元に戻す
      } catch {
        // 設定できない環境では、何もしない
      }
    }

    /** 演出を終える(覆いを非表示にし、終了を知らせる)。 */
    function finish() { // 終了の処理関数
      if (finished) {
        return;
      }
      finished = true;
      release();
      root!.dataset.state = TOP_OPENING_DONE; // 覆いは、CSSで非表示になる
      window.dispatchEvent(new Event(TOP_OPENING_DONE_EVENT)); // メインビジュアルなどへ、終了を知らせる
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" }); // 再生するときは、ページ上部から始める

    const start = logo.getBoundingClientRect(); // 開始時のロゴの位置・大きさ
    const target = headerLogo?.getBoundingClientRect(); // 到着先(ヘッダーのロゴ)の位置・大きさ

    if (!target || target.height === 0 || start.height === 0) {
      // 到着先を測れないときは、移動せず、覆いだけを消す(本文が隠れたままにしない)
      const fade = root.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: TOP_OPENING_HOLD_MS,
        duration: TOP_OPENING_FADE_MS,
        fill: "both",
      });
      animations.push(fade);
      fade.finished.then(finish, finish);
      return () => release();
    }

    const dx = target.left + target.width / 2 - (start.left + start.width / 2); // 中心の移動量(横)
    const dy = target.top + target.height / 2 - (start.top + start.height / 2); // 中心の移動量(縦)
    // 【修正】縮小率は高さで求める。ヘッダーの画像は、読み込み前だと幅が正しくないことがある(高さはCSSで固定)
    const scale = target.height / start.height; // 縮小率

    const move = logo.animate(
      [
        { transform: "translate(0px, 0px) scale(1)" },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
      ],
      {
        delay: TOP_OPENING_HOLD_MS, // 【追加】最初に、中央で大きく見せる
        duration: TOP_OPENING_MOVE_MS,
        easing: "cubic-bezier(0.65, 0, 0.35, 1)",
        fill: "both", // 待っている間は開始の位置、終わったら到着の位置を保つ
      },
    );
    animations.push(move);

    move.finished.then(() => {
      // ロゴがヘッダーに収まった。動かしたロゴは隠さず、覆いごと消す(覆いの下のヘッダーのロゴと、同じ位置で重なる)
      const fade = root.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: TOP_OPENING_FADE_MS,
        easing: "linear",
        fill: "forwards",
      });
      animations.push(fade);
      return fade.finished;
    }).then(finish, finish); // 失敗しても、必ず終わらせる

    return () => release(); // 画面を離れるとき・再実行のときは、停止して、元に戻す
  }, []);

  return (
    <div
      ref={rootRef}
      data-top-opening=""
      aria-hidden="true"
      suppressHydrationWarning
      className="top-opening-overlay"
      style={{ "--opening-failsafe-delay": `${TOP_OPENING_TOTAL_MS + 2800}ms` } as CSSProperties} // 保険の待ち時間(演出の全体より後)
    >
      {/* 中央のロゴ。動かすのは、この枠(transform) */}
      <div
        ref={logoRef}
        className="absolute left-1/2 top-1/2 -ml-[var(--opening-logo-half)] -mt-[var(--opening-logo-half)]"
        style={{ width: "var(--opening-logo-size)", height: "var(--opening-logo-size)" }}
      >
        <Image
          src="/images/logo.png"
          alt=""
          width={1024}
          height={1024}
          priority
          className="h-full w-full object-contain"
        />
      </div>
    </div>
  );
}
