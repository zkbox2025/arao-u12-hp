// components/public/top-hero/TopHeroVisual.tsx
// 公開トップページのメインビジュアル(背景写真のクロスフェード + 固定表示のクラブ名)

"use client";

import Image from "next/image"; // 画像を最適なサイズで配信するComponent
import { Pause, Play } from "lucide-react"; // 一時停止・再開のアイコン
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";

import {
  TOP_HERO_ASPECT, // 表示領域の縦横比
  TOP_HERO_FADE_MS, // クロスフェードの時間
  TOP_HERO_INTERVAL_MS, // 写真の切り替え間隔
} from "@/constants/top-hero";
import {
  TOP_OPENING_DONE_EVENT, // ロゴオープニングの終了を知らせるイベント名
  isTopOpeningPlaying, // 【修正】ロゴオープニングを再生中かを返す関数
} from "@/lib/top-opening/top-opening-state";

/** 公開画面に渡す、写真1枚の表示用データ。 */
export type TopHeroVisualImage = {
  id: string; // ID
  imageUrl: string; // 公開URL
  imageAlt: string; // 代替テキスト
  unoptimized?: boolean; // 画像の最適化を使わないか(ローカルのhttpの画像用)
  mobile: { x: number; y: number }; // スマホの中心位置(%)
  desktop: { x: number; y: number }; // PCの中心位置(%)
};

/** メインビジュアルの入力。 */
type Props = {
  clubNameLines: readonly string[]; // 中央に常時表示するクラブ名(行ごと。上の行から順に)
  images: TopHeroVisualImage[]; // 表示順の写真(0枚でもよい)
  fixedBackground?: boolean; // 写真を、画面全体の固定背景にするか(falseなら、枠の中だけに表示する。値は constants/top-hero.ts の設定で決まり、スクロールでは変わらない)
};

/** 「動きを減らす」設定の変化を購読する。 */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * 動きを減らす設定の変化を購読する(useSyncExternalStore用)。
 * @param onChange 変化したときに呼ぶ関数。
 * @returns 購読を解除する関数。
 */
function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION_QUERY); // 設定の判定オブジェクト
  query.addEventListener("change", onChange); // 変化の購読
  return () => query.removeEventListener("change", onChange);
}

/**
 * 動きを減らす設定が有効かを返す。
 * @returns 有効ならtrue。
 */
function getReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * ロゴオープニングの終了を購読する(useSyncExternalStore用)。
 * @param onChange 変化したときに呼ぶ関数。
 * @returns 購読を解除する関数。
 */
function subscribeOpening(onChange: () => void): () => void {
  window.addEventListener(TOP_OPENING_DONE_EVENT, onChange); // 終了イベントの購読
  return () => window.removeEventListener(TOP_OPENING_DONE_EVENT, onChange);
}

/**
 * メインビジュアル。写真だけが切り替わり、クラブ名の位置は変わらない。
 * @param props クラブ名(行ごと)と写真の一覧。
 * @returns 画面全幅のメインビジュアル。
 */
export function TopHeroVisual({ clubNameLines, images, fixedBackground = false }: Props) {
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false); // 動きを減らす設定(サーバー側の描画ではfalse)
  const openingPlaying = useSyncExternalStore(subscribeOpening, isTopOpeningPlaying, () => false); // ロゴオープニングの再生中か(終わるまで、自動切り替えを始めない)
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(new Set()); // 読み込みに失敗した写真
  const [active, setActive] = useState(0); // 表示中の写真の番号
  const [reach, setReach] = useState(0); // ここまで表示した写真の番号(次の1枚を先読みするため)
  const [paused, setPaused] = useState(false); // 利用者が停止したか
  const [pageHidden, setPageHidden] = useState(false); // タブが裏に回っているか

  const visibleImages = images.filter((image) => !failedIds.has(image.id)); // 読み込みに失敗した写真を除く
  const count = visibleImages.length;
  const current = count > 0 ? active % count : 0; // 写真の数が減っても範囲内にする
  const canRotate = count >= 2 && !reducedMotion; // 2枚以上で、動きを減らす設定でないときだけ切り替える
  const running = canRotate && !paused && !pageHidden && !openingPlaying; // 実際に自動で切り替えているか(オープニングの再生中は待つ)

  useEffect(() => { // タブの表示状態を監視するhook(裏に回っている間は止める)
    /** タブの表示状態を反映する。 */
    function handleVisibility() { // 表示状態の変化の処理関数
      setPageHidden(document.visibilityState === "hidden");
    }
    document.addEventListener("visibilitychange", handleVisibility); // イベント登録メソッド
    return () => document.removeEventListener("visibilitychange", handleVisibility); // 解除メソッド
  }, []);

  useEffect(() => { // 一定時間ごとに、次の写真へ切り替えるhook
    if (!running) {
      return undefined;
    }
    const timer = window.setInterval(() => { // 定期実行の標準関数
      setActive((previous) => {
        const next = (previous + 1) % count;
        setReach((value) => Math.max(value, next)); // 表示した範囲を更新する
        return next;
      });
    }, TOP_HERO_INTERVAL_MS);
    return () => window.clearInterval(timer); // 停止・再開・画面を離れるときに、必ず解除する
  }, [running, count]);

  /**
   * 写真の読み込み失敗を記録する(本文・クラブ名は、写真に関係なく表示し続ける)。
   * @param id 失敗した写真のID。
   */
  function handleImageError(id: string) { // 読み込み失敗の処理関数
    setFailedIds((previous) => new Set(previous).add(id));
  }

  const frameStyle = {
    "--hero-aspect-m": TOP_HERO_ASPECT.mobile,
    "--hero-aspect-d": TOP_HERO_ASPECT.desktop,
  } as CSSProperties; // 縦横比をCSS変数で渡す(管理画面のプレビューと同じ値)

  /** 写真の層(クロスフェードする写真。クラブ名とは別の層にして、写真だけが切り替わる) */
  const photoLayer = (
    <div className="absolute inset-0" aria-live="off">
      {visibleImages.map((image, index) => {
        const shouldRender = index === 0 || index <= reach + 1; // 最初の写真と、次の1枚までを読み込む
        if (!shouldRender) {
          return null;
        }
        const isActive = index === current;
        const style = {
          "--hero-pos-m": `${image.mobile.x}% ${image.mobile.y}%`,
          "--hero-pos-d": `${image.desktop.x}% ${image.desktop.y}%`,
          transitionDuration: `${TOP_HERO_FADE_MS}ms`,
        } as CSSProperties; // 位置はCSS変数で渡し、スマホ・PCの切り替えはCSSで行う
        return (
          <Image
            key={image.id}
            src={image.imageUrl}
            alt={image.imageAlt}
            fill
            sizes="100vw"
            unoptimized={image.unoptimized}
            priority={index === 0}
            aria-hidden={isActive ? undefined : true}
            onError={() => handleImageError(image.id)}
            className={`top-hero-img transition-opacity motion-reduce:transition-none ${
              isActive ? "opacity-100" : "opacity-0"
            }`}
            style={style}
          />
        );
      })}
    </div>
  );

  /** 一時停止・再開のボタン(固定背景のときは、本文を読んでいる間も押せるよう画面に固定し、本文の邪魔にならない小さな丸いボタンにする) */
  const pauseLabel = paused ? "写真の自動切り替えを再開" : "写真の自動切り替えを停止"; // ボタンの説明
  const pauseButton = canRotate ? (
    <button
      type="button"
      onClick={() => setPaused((value) => !value)} // 停止・再開を切り替えるコールバック
      aria-pressed={paused}
      title={pauseLabel}
      className={`${
        fixedBackground
          ? "fixed bottom-4 left-3 z-20 h-11 w-11 justify-center"
          : "absolute bottom-3 right-3 gap-2 px-4"
      } flex min-h-11 items-center rounded-full bg-black/55 py-2 text-xs font-bold text-white transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white`}
    >
      {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
      <span className={fixedBackground ? "sr-only" : undefined}>{pauseLabel}</span>
    </button>
  ) : null;

  /** クラブ名(写真に焼き込まず、独立した文字として常時表示。写真枠の上部中央に配置し、写真が切り替わっても同じ位置) */
  const clubName = (
    <div className="absolute inset-0 flex items-start justify-center px-4 pt-5 sm:pt-8">
      <h1
        id="top-hero-title"
        className="text-center text-xl font-black leading-tight tracking-widest min-[360px]:text-2xl text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.5)] sm:text-4xl lg:text-5xl"
      >
        {clubNameLines.map((line, index) => (
          <span key={line} className="block">
            {line}
            {index < clubNameLines.length - 1 ? " " : null}
          </span>
        ))}
      </h1>
    </div>
  );

  if (fixedBackground) {
    // 写真は、画面全体に固定された背景(1つの共通のスライドショー)。メインビジュアルの枠は、透明な窓にして、写真をはっきり見せる
    return (
      <>
        <div className="fixed inset-0 -z-10 overflow-hidden bg-green-800">{photoLayer}</div>
        <section
          aria-labelledby="top-hero-title"
          className="top-hero-bleed top-hero-frame"
          style={frameStyle}
        >
          {clubName}
        </section>
        {pauseButton}
      </>
    );
  }

  return (
    <section
      aria-labelledby="top-hero-title"
      className="top-hero-bleed top-hero-frame overflow-hidden bg-green-800"
      style={frameStyle}
    >
      {photoLayer}
      {clubName}
      {pauseButton}
    </section>
  );
}
