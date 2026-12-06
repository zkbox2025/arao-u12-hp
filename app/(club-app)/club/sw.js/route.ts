// app/(club-app)/club/sw.js/route.ts
// クラブアプリのService Workerを /club/sw.js で配信する(有効範囲は /club/ 配下だけ)

import {
  CLUB_SERVICE_WORKER_SOURCE,//Service Workerのソース文字列
} from "@/app/(club-app)/club/club-service-worker-source";

/**
 * Service Workerのスクリプトを返す。ブラウザーが常に最新を確認できるようキャッシュさせない。
 * @returns JavaScriptとして返すResponse
 */
export function GET(): Response {
  return new Response(CLUB_SERVICE_WORKER_SOURCE, { // Response生成の標準クラス
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
