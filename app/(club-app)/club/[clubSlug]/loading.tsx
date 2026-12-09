// app/(club-app)/club/[clubSlug]/loading.tsx
// 【追加】クラブアプリ共通の読み込み表示。フッターなどでページを切り替えたとき、すぐに枠を出す(個別のloadingがないページ用)

/**
 * ページの読み込み中に、すぐ表示する枠。ヘッダーとフッターは、そのまま残る。
 * @returns 読み込み中の骨組み表示
 */
export default function ClubAppLoading() {
  return (
    <section
      aria-busy="true"
      aria-live="polite"
      className="space-y-6"
    >
      <p className="sr-only">
        読み込んでいます。
      </p>

      <header className="space-y-3">
        <div className="h-8 w-40 animate-pulse rounded bg-neutral-200" />
        <div className="h-4 w-64 max-w-full animate-pulse rounded bg-neutral-100" />
      </header>

      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, index) => ( // 配列を作る標準メソッド / 骨組みを並べるコールバック
          <div
            key={`app-loading-${index}`}
            className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4"
          >
            <div className="h-5 w-3/4 animate-pulse rounded bg-neutral-200" />
            <div className="h-4 w-56 animate-pulse rounded bg-neutral-100" />
            <div className="h-4 w-40 animate-pulse rounded bg-neutral-100" />
          </div>
        ))}
      </div>
    </section>
  );
}
