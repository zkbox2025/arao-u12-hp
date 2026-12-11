// components/public/top-opening/TopOpening.tsx
// 公開ページのレイアウトに置く、ロゴオープニング(覆いの要素 + 再生の判定スクリプト)。サーバー側のComponent。

import {
  TOP_OPENING_DECISION_SCRIPT, // 再生するかを決める、画面表示前のスクリプト
} from "@/lib/top-opening/top-opening-state";

import { TopOpeningOverlay } from "./TopOpeningOverlay"; // 覆いとロゴの演出(クライアント側)

/**
 * 覆いの要素と、そのすぐ後ろの判定スクリプトを出力する。
 * 判定スクリプトは、最初の描画の前に実行され、再生するときだけ覆いを表示する(再生しないとき、一瞬も表示されない)。
 * @returns 覆いの要素と判定スクリプト。
 */
export function TopOpening() {
  return (
    <>
      <TopOpeningOverlay />
      <script dangerouslySetInnerHTML={{ __html: TOP_OPENING_DECISION_SCRIPT }} />
    </>
  );
}
