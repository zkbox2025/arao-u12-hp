// components/public/scroll-reveal/ScrollReveal.tsx
// 公開トップページの本文の各セクションを、画面に入ったときに、下から少し上へ動かしながら表示する(フェードアップ)

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  TOP_OPENING_DONE_EVENT, // ロゴオープニングの終了を知らせるイベント名
  isTopOpeningPlaying, // ロゴオープニングを再生中かを返す関数
} from "@/lib/top-opening/top-opening-state";

/** セクションの上端が、画面の下からこの割合まで入ったら、表示を始める。 */
const TRIGGER_ROOT_MARGIN = "0px 0px -12% 0px";

/** 表示の状態。pending=表示前、shown=動きながら表示、instant=動かさず、すぐ表示。 */
type RevealState = "pending" | "shown" | "instant";

/** スクロールリビールの入力。 */
type Props = {
  children: ReactNode; // セクション全体(見出し・写真・文章を含む)
};

/**
 * セクション全体を、ひとまとまりとして、フェードアップさせる枠。
 * - 各セクションにつき、1回のページ表示中に1回だけ(表示したら、監視をやめる)。
 * - 位置の移動と透明度だけを変え、配置やページの高さは変えない。
 * - 動きを減らす設定・ページ内リンク・履歴移動・フォーカスが入ったときは、すぐ表示する。
 * - JavaScriptが動かなくても、CSSの保険(globals.css・noscript)で、必ず表示される。
 * - ロゴオープニングを再生中は、終了を待ってから、監視を始める。
 * @param props セクション全体。
 * @returns 枠で包んだセクション。
 */
export function ScrollReveal({ children }: Props) {
  const ref = useRef<HTMLDivElement>(null); // 枠の要素
  const [state, setState] = useState<RevealState>("pending"); // 表示の状態

  useEffect(() => { // 画面表示後に、画面に入ったかの監視を始めるhook
    const element = ref.current;
    if (!element) {
      return undefined;
    }

    element.setAttribute("data-reveal-armed", ""); // JavaScriptが動き始めた印(CSSの保険を止める)

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return undefined; // 動きを減らす設定では、演出しない(CSSが、通常表示にする)
    }

    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined; // ページの開き方
    // URLに # が付いているか、ブラウザの「戻る・進む」操作で開かれた場合なら、instantMode を true にする
    const instantMode = window.location.hash !== "" || navigation?.type === "back_forward";

    let observer: IntersectionObserver | null = null; // 画面に入ったかの監視
    let revealed = false; // 表示済みか(1回だけ)

    /**
     * 表示する(1回だけ)。表示したら、監視を止める。
     * @param instant 動かさず、すぐ表示するか。
     */
    function reveal(instant: boolean) { // 表示の処理関数
      if (revealed) {
        return;
      }
      revealed = true;
      observer?.disconnect(); // 監視の停止
      setState(instant ? "instant" : "shown");
    }

    /** 画面に入ったかの監視を始める。 */
    function startObserving() { // 監視開始の処理関数
      observer = new IntersectionObserver((entries) => { // 画面との交差を監視する標準のAPI
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal(instantMode); // 画面に入った(上端が、画面の下から約12%入った)
          } else if (entry.boundingClientRect.bottom <= 0) {
            reveal(true); // すでに画面の上へ過ぎたセクションは、すぐ表示する(位置の指定で、途中から開いたとき)
          }
        }
      }, { rootMargin: TRIGGER_ROOT_MARGIN });
      observer.observe(element!);
    }

    /** キーボードでフォーカスが入ったセクションは、表示前のままにしない。 */
    function handleFocusIn() { // フォーカスの処理関数
      reveal(true);
    }
    element.addEventListener("focusin", handleFocusIn); // イベント登録メソッド

    if (isTopOpeningPlaying()) {
      // ロゴオープニングを再生中は、終了後に、監視を始める(画面内のセクションも、終了後に表示を始める)
      window.addEventListener(TOP_OPENING_DONE_EVENT, startObserving, { once: true });
    } else {
      startObserving();
    }

    return () => { // 画面を離れるとき・再実行のときの後始末
      observer?.disconnect(); // 監視の解除
      element.removeEventListener("focusin", handleFocusIn);//element につけていた "focusin"（要素内へキーボードやタップでフォーカスが入ったときの検知）イベントの登録を解除します。
      window.removeEventListener(TOP_OPENING_DONE_EVENT, startObserving);//オープニング終了を待つために登録していたイベントリスナーを外します。
    };
  }, []);

  return (
    <div
      ref={ref}
      data-reveal={state === "pending" ? "pending" : "shown"}
      data-reveal-instant={state === "instant" ? "" : undefined}
    >
      {children}
    </div>
  );
}
