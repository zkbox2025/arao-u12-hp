// app/(club-app)/club-legal/_components/LegalPageShell.tsx
// 利用規約・プライバシーポリシーの共通の枠(見出し・最終更新日・戻る)。

import type { ReactNode } from "react"; // 画面の子要素の型

import {
  CLUB_LEGAL_UPDATED_AT, // 最終更新日の表記(定数)
} from "@/domain/club/legal/legal-paths";

import { LegalBackButton } from "./LegalBackButton"; // 前の画面へ戻るボタン

/** 共通の枠の入力。 */
type Props = {
  eyebrow?: string; // 見出しの上の補足ラベル(例: クラブ運営アプリ)
  title: string; // 見出し
  children: ReactNode; // 本文
};

/**
 * 規約類の共通の枠。
 * @param props 見出しと本文。
 * @returns 枠付きの画面。
 */
export function LegalPageShell({
  eyebrow = "クラブ運営アプリ",
  title,
  children,
}: Props) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <article className="mx-auto max-w-2xl space-y-6 rounded-lg bg-white p-6 shadow-sm">
        <LegalBackButton />
        <header className="space-y-1">
          {eyebrow ? (
            <p className="text-xs font-semibold tracking-wide text-slate-500">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-600">最終更新日: {CLUB_LEGAL_UPDATED_AT}</p>
        </header>
        <div className="space-y-6 text-sm leading-7 text-slate-800">{children}</div>
      </article>
    </main>
  );
}