// app/(club-app)/club-legal/_components/LegalSection.tsx
// 規約類の、見出し付きの1節。

import type { ReactNode } from "react"; // 画面の子要素の型

/** 1節の入力。 */
type Props = {
  title: string; // 節の見出し
  children: ReactNode; // 節の本文
};

/**
 * 見出し付きの1節。
 * @param props 見出しと本文。
 * @returns 1節。
 */
export function LegalSection({ title, children }: Props) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}
