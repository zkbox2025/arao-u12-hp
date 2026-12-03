// app/(club-app)/club/[clubSlug]/admin/members/ClubMemberSearchList.tsx
// メンバー一覧の検索ボックスと、絞り込み後の一覧表示（ブラウザ上で即時に絞り込む）

"use client";

import {
  useId,
  useState,
  type ReactNode,
} from "react";

import {
  matchesMemberSearch,//検索文字列のすべての語を、検索対象が含むかを判定する関数
} from "@/domain/club/member/member-search";

/**
 * 【追加】絞り込み対象の1メンバー分のデータ型。
 */
export type ClubMemberSearchItem = {
  id: string; // メンバーシップID（key用）
  searchText: string; // 氏名・メール・権限・状態をつないだ検索対象
  content: ReactNode; // 表示するカード（サーバー側で作った要素）
};

/**
 * 【追加】検索ボックス付きメンバー一覧のProps型。
 */
type Props = {
  items: ClubMemberSearchItem[]; // 全メンバー分の表示データ
};

/**
 * 【追加】検索ボックスと、絞り込み後のメンバー一覧を表示するComponent。
 * 入力するたびに、氏名・メール・権限・状態で絞り込む。通信はしない。
 * @param props.items 全メンバー分の表示データ
 */
export function ClubMemberSearchList({ items }: Props) {
  const [query, setQuery] = useState(""); // 検索文字列の状態を持つhook / 文字列型
  const inputId = useId(); // 入力欄とラベルを結ぶ一意なIDを作るhook
  const visibleItems = items.filter( // 条件に合う行だけに絞るメソッド
    (item) => matchesMemberSearch(item.searchText, query), // 判定関数を呼ぶコールバック
  );
  const isFiltering = query.trim() !== ""; // 絞り込み中かの判定（trimは空白除去メソッド）

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
        <label
          htmlFor={inputId}
          className="block text-sm font-bold text-slate-900"
        >
          メンバーを検索
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)} // 入力値を状態へ反映するコールバック / 状態更新関数
            placeholder="氏名・メールアドレス・権限・状態で検索"
            autoComplete="off"
            maxLength={100}
            className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
          />
          {isFiltering ? (
            <button
              type="button"
              onClick={() => setQuery("")} // 検索文字列を空に戻すコールバック / 状態更新関数
              className="shrink-0 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              クリア
            </button>
          ) : null}
        </div>
        <p
          role="status"
          aria-live="polite"
          className="mt-2 text-sm text-slate-700"
        >
          {isFiltering
            ? `${visibleItems.length}件 / 全${items.length}件`
            : `全${items.length}件`}
        </p>
      </div>

      {visibleItems.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-slate-700">
          条件に合うメンバーはいません。
        </p>
      ) : (
        <ul className="grid gap-4">
          {visibleItems.map((item) => ( // 表示するカードを並べるメソッド
            <li
              key={item.id}
              className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              {item.content}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
