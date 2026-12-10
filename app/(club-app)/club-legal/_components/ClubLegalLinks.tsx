// app/(club-app)/club-legal/_components/ClubLegalLinks.tsx
// 「利用規約」「プライバシーポリシー」へのリンクを並べる(ログイン画面用)。

import Link from "next/link"; // アプリ内のリンク

import {
  CLUB_PRIVACY_PATH, // プライバシーポリシーのパス
  CLUB_TERMS_PATH, // 利用規約のパス
} from "@/domain/club/legal/legal-paths";

/**
 * 利用規約とプライバシーポリシーへのリンク。
 * @returns リンクの並び。
 */
export function ClubLegalLinks() {
  return (
    <nav aria-label="規約" className="flex justify-center gap-4 text-sm">
      <Link href={CLUB_TERMS_PATH} className="text-blue-600 underline">
        利用規約
      </Link>
      <Link href={CLUB_PRIVACY_PATH} className="text-blue-600 underline">
        プライバシーポリシー
      </Link>
    </nav>
  );
}
