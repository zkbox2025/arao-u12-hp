// app/page.tsx
// ルート(/)から、公開トップ(/explore)へ移す。承認済みの募集用UTMだけ、移動先へ引き継ぐ

import { redirect } from "next/navigation"; // 画面の転送関数

import {
  buildApprovedUtmQuery, // 【追加】承認済みのUTMだけをクエリ文字列にする関数
} from "@/lib/analytics/analytics-url";

/** 【追加】ルートのクエリ(Next.jsが渡す形)。 */
type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>; // 【追加】URLのクエリ
};

/**
 * 【修正】ルートを /explore へ転送する。承認済みのUTMだけ引き継ぎ、それ以外のクエリは捨てる。
 * @param props URLのクエリ。
 */
export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams; // 【追加】URLのクエリの取得
  const search = new URLSearchParams(); // 【追加】文字列に直したクエリ
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) {
        search.append(key, item); // 【追加】同じ名前が複数あるかも判定できるよう、すべて追加する
      }
    }
  }
  const utmQuery = buildApprovedUtmQuery(search.toString()); // 【追加】承認済みのUTMだけのクエリ
  redirect(utmQuery ? `/explore?${utmQuery}` : "/explore");
}
