// app/(public)/explore/page.tsx
// 公開ページのトップページ

import Link from "next/link";
import Image from "next/image";
import { ChevronDown } from "lucide-react";
import {
  findPageContentsByPageKey,
  toContentMap,
} from "@/lib/repositories/page-content";
import { buildTopSummarySections } from "./top-summary-sections";//表示用データに変更する関数
import { findLatestPublishedMonthlyPracticePlans } from "@/lib/repositories/monthly-practice-plan";//最新２件分の月別練習計画PDFを取得する関数
import { findStaffPageSetting } from "@/lib/repositories/staff";
import type {
  MonthlyPracticePlan,
  StaffPageSetting,
} from "@/types/prisma";
import {
  STAFF_TOP_SUMMARY_BODY_FALLBACK,
  STAFF_TOP_SUMMARY_TITLE_FALLBACK,
} from "@/constants/staff/fallbacks";
import { ScrollReveal } from "@/components/public/scroll-reveal/ScrollReveal"; // 【追加】セクションをフェードアップさせる枠
import { findTopHeroImages } from "@/lib/repositories/top-hero"; // 【追加】メインビジュアル写真を取得する関数
import { isAllowedHeroImageUrl } from "@/lib/top-hero/top-hero-policy"; // 【追加】公開してよい画像URLかを確認する関数
import { TopHeroVisual } from "@/components/public/top-hero/TopHeroVisual"; // 【追加】メインビジュアル
import {
  TOP_HERO_BODY_OVERLAY_CLASS, // 【追加】本文に重ねる白い半透明の覆い(クラス)
  TOP_HERO_FIXED_BACKGROUND, // 【追加】写真を画面全体の固定背景にするか
} from "@/constants/top-hero";
import { SITE_NAME_LINES } from "@/constants/site"; // 【追加】クラブ名(2行に分けた表示用)
import { MonthlyPracticePlanLinks } from "@/components/public/MonthlyPracticePlanLinks";
import { PracticeScheduleChangeLink } from "@/components/public/PracticeScheduleChangeLink";//練習スケジュール変更ページへの共通リンク

const topNavItems = [
  {
    label: "チーム紹介",
    href: "#about-summary",
  },
  {
    label: "スタッフ紹介",
    href: "#staff-summary",
  },
  {
    label: "指導方針",
    href: "#policy-summary",
  },
  {
    label: "活動内容・費用",
    href: "#summary-summary",
  },
  {
    label: "体験/見学の流れ",
    href: "#flow-summary",
  },
  {
    label: "よくある質問",
    href: "#faq-summary",
  },
] as const;

// 画像URLの許可ルール関数
function validateImageUrl(value?: string | null) {
  const imageUrl = value?.trim();

  if (!imageUrl) return "";

  if (imageUrl.startsWith("/")) {
    return imageUrl;
  }

  const allowedSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!allowedSupabaseUrl) {
    return "";
  }

  try {
    const url = new URL(imageUrl);
    const allowedUrl = new URL(allowedSupabaseUrl);

    if (url.hostname !== allowedUrl.hostname) {
      return "";
    }

    return imageUrl;
  } catch {
    return "";
  }
}

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
const [contents, monthlyPracticePlans, staffPageSetting, heroImages] =
  await Promise.all([
    findPageContentsByPageKey("TOP"),
    findLatestPublishedMonthlyPracticePlans(2),
    findStaffPageSetting(),
    findTopHeroImages(), // 【追加】メインビジュアル写真(表示順)
  ]);

// 【追加】自サイトのストレージの画像だけを、メインビジュアルに使う
const heroVisualImages = heroImages
  .filter((image) =>
    isAllowedHeroImageUrl(image.imageUrl, process.env.NEXT_PUBLIC_SUPABASE_URL),
  )
  .map((image) => ({
    id: image.id,
    imageUrl: image.imageUrl,
    imageAlt: image.imageAlt,
    unoptimized: image.imageUrl.startsWith("http://"), // ローカル(http)の画像は、最適化の対象外のホストなので、そのまま表示する
    mobile: image.mobile,
    desktop: image.desktop,
  }));

const contentMap = toContentMap(contents);
const summarySections = buildTopSummarySections(contentMap);

const topDisplaySections = summarySections.flatMap((section) => {
  if (section.id !== "about-summary") {
    return [{ type: "summary" as const, section }];
  }

  return [
    { type: "summary" as const, section },
    { type: "staff" as const },
  ];
});

  const fixedBackground = TOP_HERO_FIXED_BACKGROUND; // 【追加】固定背景にするか(falseなら変更前の表示)

  return (
    <div className={fixedBackground ? "relative z-10" : "relative"}>
      {/* 【追加】メインビジュアル(クラブ名が、この画面の見出し(h1)になる) */}
      <TopHeroVisual
        clubNameLines={SITE_NAME_LINES}
        images={heroVisualImages}
        fixedBackground={fixedBackground}
      />

      <TopPageBody fixedBackground={fixedBackground} hasPhotos={heroVisualImages.length > 0}>
      <section
        aria-label="トップページ内メニュー"
        className="border-b border-neutral-300 pb-8 pt-6 sm:pb-10 sm:pt-8"
      >

        <nav aria-label="トップページ内メニュー">
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-4">
            {topNavItems.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="flex min-h-24 flex-col items-center justify-center border border-neutral-800 bg-white px-2 py-4 text-center text-sm font-bold text-neutral-900 transition hover:bg-green-50 hover:text-green-800 sm:min-h-28 sm:text-base"
                >
                  <span>{item.label}</span>
                  <span className="mt-3 h-px w-10 bg-neutral-800" />
                  <ChevronDown className="mt-2 h-5 w-5" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </section>
      {/* 【追加】JavaScriptが無効なときは、リビールの表示前の状態にせず、すぐ表示する */}
      <noscript>
        <style>{"[data-reveal]{opacity:1!important;transform:none!important;animation:none!important}"}</style>
      </noscript>
      {monthlyPracticePlans.length > 0 ? (
  <ScrollReveal>
    <MonthlyPracticePlanSection plans={monthlyPracticePlans} />
  </ScrollReveal>
) : null}

<div className="divide-y divide-neutral-300">
  {topDisplaySections.map((item) => {
    if (item.type === "staff") {
      return (
        <ScrollReveal key="staff-summary">
          <StaffSummarySection staffPageSetting={staffPageSetting} />
        </ScrollReveal>
      );
    }

    return (
      <ScrollReveal key={item.section.id}>
      <TopSummarySection
        id={item.section.id}
        title={item.section.title}
        heading={item.section.heading}
        body={item.section.body}
        href={item.section.href}
        imageLabel={item.section.imageLabel}
        imageUrl={item.section.imageUrl}
        imageAlt={item.section.imageAlt}
      />
      </ScrollReveal>
    );
  })}
</div>

      </TopPageBody>

      <a
        href="#top"
        className="fixed bottom-5 right-4 z-20 rounded-full border border-green-800 bg-white/95 px-4 py-2 text-xs font-bold text-green-800 shadow-lg transition hover:bg-green-50 sm:bottom-8 sm:right-8 sm:text-sm"
      >
        ▲ページ上部へ
      </a>
    </div>
  );
}

/**
 * 【追加】トップページの本文部分。固定背景のときは、画面の端まで広がる白い半透明の覆いを重ね、
 * 同じ写真が、うっすら見えるようにする。固定背景でないときは、そのまま表示する。
 * @param props.fixedBackground 固定背景か。
 * @param props.hasPhotos 写真が登録されているか(ないときは、覆いを白一色にする)。
 * @param props.children 本文。
 * @returns 本文。
 */
function TopPageBody({
  fixedBackground,
  hasPhotos,
  children,
}: {
  fixedBackground: boolean;
  hasPhotos: boolean;
  children: React.ReactNode;
}) {
  if (!fixedBackground) {
    return <>{children}</>;
  }

  return (
    <div
      className={`top-hero-bleed -mb-12 pb-12 sm:-mb-16 sm:pb-16 ${
        hasPhotos ? TOP_HERO_BODY_OVERLAY_CLASS : "bg-white"
      }`}
    >
      {/* 画面の端まで広げた覆いの中で、本文は、これまでと同じ幅・余白に戻す */}
      <div className="mx-auto w-full max-w-5xl px-5 sm:px-6 lg:px-8">{children}</div>
    </div>
  );
}

type TopSummarySectionProps = {
  id: string;
  title: string;
  heading: string;
  body: string;
  href: string;
  imageLabel: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
};

function MonthlyPracticePlanSection({
  plans,
}: {
  plans: MonthlyPracticePlan[];
}) {
  return (
    <section
      aria-labelledby="monthly-practice-plan-title"
      className="border-b border-neutral-300 py-6"
    >
      <MonthlyPracticePlanLinks
        plans={plans}
        title="月別練習計画"
        showDescription
      >
        <PracticeScheduleChangeLink />
      </MonthlyPracticePlanLinks>
    </section>
  );
}

function StaffSummarySection({
  staffPageSetting,
}: {
  staffPageSetting: StaffPageSetting | null;
}) {
  const safeImageUrl = validateImageUrl(staffPageSetting?.topImageUrl);

  const heading =
    staffPageSetting?.topSummaryTitle || STAFF_TOP_SUMMARY_TITLE_FALLBACK;

  const body =
    staffPageSetting?.topSummaryBody || STAFF_TOP_SUMMARY_BODY_FALLBACK;

  return (
    <section
      id="staff-summary"
      aria-labelledby="staff-summary-title"
      className="scroll-section py-10 sm:py-14"
    >
      <div className="space-y-5">
        <h2 className="text-left text-2xl font-black tracking-wide text-neutral-900 sm:text-3xl">
          スタッフ紹介
        </h2>

        {safeImageUrl ? (
          <div className="relative aspect-video w-full overflow-hidden border border-neutral-300 bg-neutral-100">
            <Image
              src={safeImageUrl}
              alt={staffPageSetting?.topImageAlt || "スタッフ紹介"}
              fill
              unoptimized
              className="object-cover"
            />
          </div>
        ) : (
          <div className="flex aspect-video w-full items-center justify-center border border-neutral-300 bg-neutral-100">
            <span className="text-sm font-bold tracking-[0.3em] text-neutral-400">
              STAFF
            </span>
          </div>
        )}

        <div className="space-y-4">
          <h3
            id="staff-summary-title"
            className="whitespace-pre-wrap text-xl font-black leading-relaxed text-neutral-900 sm:text-2xl"
          >
            {heading}
          </h3>

          <p className="whitespace-pre-wrap leading-8 text-neutral-700">
            {body}
          </p>
        </div>

        <div className="flex justify-end">
          <Link
            href="/staff#top"
            className="inline-flex items-center justify-center bg-green-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-green-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
          >
            詳しくみる
            <span className="ml-2" aria-hidden="true">
              ⇀
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}


function TopSummarySection({
  id,
  title,
  heading,
  body,
  href,
  imageLabel,
  imageUrl,
  imageAlt,
}: TopSummarySectionProps) {
  const safeImageUrl = validateImageUrl(imageUrl);

  return (
    <section id={id} className="scroll-section py-10 sm:py-14">
      <div className="space-y-5">
        <h2 className="text-left text-2xl font-black tracking-wide text-neutral-900 sm:text-3xl">
          {title}
        </h2>

        {safeImageUrl ? (
          <div className="relative aspect-video w-full overflow-hidden border border-neutral-300 bg-neutral-100">
            <Image
              src={safeImageUrl}
              alt={imageAlt || title}
              fill
              unoptimized
              className="object-cover"
            />
          </div>
        ) : (
          <div className="flex aspect-video w-full items-center justify-center border border-neutral-300 bg-neutral-100">
            <span className="text-sm font-bold tracking-[0.3em] text-neutral-400">
              {imageLabel}
            </span>
          </div>
        )}

        <div className="space-y-4">
          <h3 className="whitespace-pre-wrap text-xl font-black leading-relaxed text-neutral-900 sm:text-2xl">
            {heading}
          </h3>

          <p className="whitespace-pre-wrap leading-8 text-neutral-700">
            {body}
          </p>
        </div>

        <div className="flex justify-end">
          <Link
            href={href}
            className="inline-flex items-center justify-center bg-green-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-green-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
          >
            詳しくみる
            <span className="ml-2" aria-hidden="true">
              ⇀
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}