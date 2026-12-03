// app/(club-app)/club/[clubSlug]/events/[eventId]/not-found.tsx
// 会員用イベント詳細の404表示

import {
  ClubContentListLink,
} from "@/app/(club-app)/club/_components/ClubContentListLink"; // 【追加】一覧へ戻るリンクComponent

/**
 * 【追加】イベント詳細が存在しない・閲覧できないときの404表示Component。
 * 戻り値は、一覧へ戻るリンクを含むReact要素。
 */
export default function ClubEventDetailNotFound() { // 404表示のComponent
  return (
    <section className="rounded-lg border border-neutral-300 bg-white p-8 text-center">
      <h1 className="text-xl font-bold text-neutral-900">
        イベントが見つかりません
      </h1>

      <p className="mt-3 text-sm leading-6 text-neutral-600">
        削除されたか、公開が終了したか、現在の役割では閲覧できないイベントです。
      </p>

      {/* 一覧へ戻るリンクComponent */}
      <ClubContentListLink content="events">
        イベント一覧へ戻る
      </ClubContentListLink>
    </section>
  );
}
