// app/admin/(dashboard)/top-settings/HeroImageSettings.tsx
// トップページ設定の「メインビジュアル写真」。編集は画面の中だけで行い、「保存」が成功してから公開画面へ反映する。

"use client";

import Image from "next/image"; // 画像表示Component
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";

import {
  TOP_HERO_ALLOWED_LABEL, // 対応形式の説明
  TOP_HERO_ALLOWED_TYPES, // 対応する画像形式
  TOP_HERO_ALT_MAX_LENGTH, // 代替テキストの最大文字数
  TOP_HERO_ASPECT, // 表示領域の縦横比(公開画面と同じ値)
  TOP_HERO_BACKGROUND_PREVIEW_ASPECT, // 固定背景のときの、プレビューの縦横比(画面の形)
  TOP_HERO_FIXED_BACKGROUND, // 写真を画面全体の固定背景にするか
  TOP_HERO_DEFAULT_FOCAL, // 位置の既定値
  TOP_HERO_MAX_FILE_SIZE, // 写真1枚の容量の上限
  TOP_HERO_MAX_IMAGES, // 写真の最大枚数
} from "@/constants/top-hero";
import type { TopHeroImageView } from "@/lib/repositories/top-hero"; // 写真の表示用データの型

import {
  discardHeroImageAction, // 未保存の画像を捨てるAction
  saveHeroImagesAction, // 一覧を保存するAction
  uploadHeroImageAction, // 写真をアップロードするAction
} from "./hero-actions";

/** 編集中の写真1枚。 */
type EditItem = {
  imagePath: string; // ストレージ内のパス(一覧の中で一意)
  imageUrl: string; // 表示用のURL
  imageAlt: string; // 代替テキスト
  mobile: { x: number; y: number }; // スマホの中心位置(%)
  desktop: { x: number; y: number }; // PCの中心位置(%)
  staged: boolean; // 未保存でアップロードした画像か
};

/** 位置を調整する対象の端末。 */
type Device = "mobile" | "desktop";

/** 画面に出す処理の状態。 */
type Status =
  | { kind: "idle" }
  | { kind: "uploading" }
  | { kind: "saving" }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

/** メインビジュアル写真の設定の入力。 */
type Props = {
  initialImages: TopHeroImageView[]; // 公開中の写真(表示順)
};

/**
 * 公開中の写真を、編集用の形に変える。
 * @param images 公開中の写真。
 * @returns 編集用の一覧。
 */
function toEditItems(images: TopHeroImageView[]): EditItem[] {
  return images.map((image) => ({
    imagePath: image.imagePath,
    imageUrl: image.imageUrl,
    imageAlt: image.imageAlt,
    mobile: image.mobile,
    desktop: image.desktop,
    staged: false,
  }));
}

/**
 * 編集内容を、保存・比較用の文字列にする(未保存の変更があるかの判定に使う)。
 * @param items 編集中の一覧。
 * @returns JSON文字列。
 */
function serialize(items: EditItem[]): string {
  return JSON.stringify(
    items.map((item) => ({
      imagePath: item.imagePath,
      imageAlt: item.imageAlt,
      mobile: item.mobile,
      desktop: item.desktop,
    })),
  );
}

/**
 * 選んだファイルを、画面の側で先に確認する(サーバー側でも、同じ内容を検証する)。
 * @param file 選んだファイル。
 * @returns 問題があればメッセージ。なければnull。
 */
function checkFile(file: File): string | null {
  if (!(TOP_HERO_ALLOWED_TYPES as readonly string[]).includes(file.type)) {
    return `対応していない形式です。${TOP_HERO_ALLOWED_LABEL}を選んでください。`;
  }
  if (file.size > TOP_HERO_MAX_FILE_SIZE) {
    return "写真の容量が大きすぎます。5MB以下にしてください。";
  }
  return null;
}

/**
 * メインビジュアル写真の設定。
 * @param props 公開中の写真。
 * @returns 設定の画面。
 */
export function HeroImageSettings({ initialImages }: Props) {
  const [items, setItems] = useState<EditItem[]>(() => toEditItems(initialImages)); // 編集中の一覧
  const [baseline, setBaseline] = useState(() => serialize(toEditItems(initialImages))); // 保存済みの内容
  const [status, setStatus] = useState<Status>({ kind: "idle" }); // 処理の状態
  const busyRef = useRef(false); // 多重実行を防ぐ印
  const addInputId = useId();

  const busy = status.kind === "uploading" || status.kind === "saving"; // 処理中か
  const dirty = serialize(items) !== baseline; // 未保存の変更があるか

  useEffect(() => { // 未保存のまま画面を閉じようとしたときに、確認を出すhook
    if (!dirty) {
      return undefined;
    }
    /** 画面を離れる前の確認を出す。 */
    function handleBeforeUnload(event: BeforeUnloadEvent) { // 離脱前の処理関数
      event.preventDefault();
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  /**
   * 1枚のファイルをアップロードする(DBは変えない)。
   * @param file 選んだファイル。
   * @returns 成功したら、画像のパスとURL。失敗したらnull(メッセージは画面へ出す)。
   */
  const uploadOne = useCallback(async (file: File) => { // アップロードの処理関数
    const problem = checkFile(file); // 画面側の事前確認
    if (problem) {
      setStatus({ kind: "error", message: problem });
      return null;
    }
    const formData = new FormData(); // 送信するフォーム
    formData.set("file", file);
    const result = await uploadHeroImageAction(formData); // サーバーへ保存するAction
    if (!result.ok) {
      setStatus({ kind: "error", message: result.message });
      return null;
    }
    return result;
  }, []);

  /**
   * 写真を追加する。
   * @param files 選んだファイル(空き枠の数まで)。
   */
  async function addFiles(files: File[]) { // 追加の処理関数
    if (busyRef.current || files.length === 0) {
      return;
    }
    busyRef.current = true;
    setStatus({ kind: "uploading" });
    try {
      const room = TOP_HERO_MAX_IMAGES - items.length; // 追加できる枚数
      for (const file of files.slice(0, room)) {
        const uploaded = await uploadOne(file); // 1枚ずつ、順番にアップロードする
        if (!uploaded) {
          return; // 失敗のメッセージは表示済み
        }
        setItems((previous) => [
          ...previous,
          {
            imagePath: uploaded.imagePath,
            imageUrl: uploaded.imageUrl,
            imageAlt: "",
            mobile: { x: TOP_HERO_DEFAULT_FOCAL, y: TOP_HERO_DEFAULT_FOCAL },
            desktop: { x: TOP_HERO_DEFAULT_FOCAL, y: TOP_HERO_DEFAULT_FOCAL },
            staged: true,
          },
        ]);
      }
      setStatus(
        files.length > room
          ? { kind: "error", message: `写真は最大${TOP_HERO_MAX_IMAGES}枚までです。入りきらない分は追加していません。` }
          : { kind: "idle" },
      );
    } finally {
      busyRef.current = false;
    }
  }

  /**
   * 写真を差し替える(説明は引き継ぎ、位置は中央に戻す)。
   * @param imagePath 差し替える写真のパス。
   * @param file 新しいファイル。
   */
  async function replaceFile(imagePath: string, file: File) { // 差し替えの処理関数
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setStatus({ kind: "uploading" });
    try {
      const uploaded = await uploadOne(file); // アップロードの処理関数
      if (!uploaded) {
        return;
      }
      const old = items.find((item) => item.imagePath === imagePath); // 差し替え前の写真
      setItems((previous) =>
        previous.map((item) =>
          item.imagePath === imagePath
            ? {
                ...item,
                imagePath: uploaded.imagePath,
                imageUrl: uploaded.imageUrl,
                mobile: { x: TOP_HERO_DEFAULT_FOCAL, y: TOP_HERO_DEFAULT_FOCAL },
                desktop: { x: TOP_HERO_DEFAULT_FOCAL, y: TOP_HERO_DEFAULT_FOCAL },
                staged: true,
              }
            : item,
        ),
      );
      if (old?.staged) {
        void discardHeroImageAction(old.imagePath); // 未保存の古い画像は、すぐ片付ける(保存済みの画像は、保存の成功後に整理される)
      }
      setStatus({ kind: "idle" });
    } finally {
      busyRef.current = false;
    }
  }

  /**
   * 写真を一覧から外す(保存するまで、公開画面は変わらない)。
   * @param imagePath 外す写真のパス。
   */
  function removeItem(imagePath: string) { // 削除の処理関数
    const target = items.find((item) => item.imagePath === imagePath); // 外す写真
    setItems((previous) => previous.filter((item) => item.imagePath !== imagePath));
    if (target?.staged) {
      void discardHeroImageAction(target.imagePath); // 未保存の画像は、すぐ片付ける
    }
  }

  /**
   * 表示順を1つ動かす。
   * @param index 動かす写真の番号。
   * @param delta -1で上へ、1で下へ。
   */
  function moveItem(index: number, delta: -1 | 1) { // 並べ替えの処理関数
    setItems((previous) => {
      const target = index + delta;
      if (target < 0 || target >= previous.length) {
        return previous;
      }
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]]; // 入れ替える
      return next;
    });
  }

  /**
   * 写真の1項目を更新する。
   * @param imagePath 対象の写真のパス。
   * @param patch 変える内容。
   */
  function updateItem(imagePath: string, patch: Partial<EditItem>) { // 更新の処理関数
    setItems((previous) =>
      previous.map((item) => (item.imagePath === imagePath ? { ...item, ...patch } : item)),
    );
  }

  /** 保存する。成功したときだけ、公開画面へ反映される。 */
  async function save() { // 保存の処理関数
    if (busyRef.current || !dirty) {
      return;
    }
    busyRef.current = true;
    setStatus({ kind: "saving" });
    try {
      const result = await saveHeroImagesAction(serialize(items)); // 一覧を保存するAction
      if (!result.ok) {
        setStatus({ kind: "error", message: result.message }); // 編集中の内容は、そのまま残す
        return;
      }
      const saved = toEditItems(result.images); // 保存後の最新の一覧
      setItems(saved);
      setBaseline(serialize(saved));
      setStatus({ kind: "success", message: "保存しました。公開ページに反映されました。" });
    } catch {
      setStatus({ kind: "error", message: "保存できませんでした。公開中の設定は変わっていません。" });
    } finally {
      busyRef.current = false;
    }
  }

  return (
    <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm" aria-labelledby="hero-settings-title">
      <div className="border-b border-neutral-200 pb-4">
        <h2 id="hero-settings-title" className="text-xl font-black text-neutral-900">
          メインビジュアル写真
        </h2>
        <p className="mt-2 text-sm leading-7 text-neutral-600">
          トップページの上部で、自動で切り替わる背景写真です。最大{TOP_HERO_MAX_IMAGES}枚まで登録できます。
          ここでの操作は、「保存」を押すまで、公開ページに反映されません。
          スマホを縦向きにして撮った写真(縦:横＝16：9)で投稿すると、ちょうどよくきれいに写ります。
        </p>
        <p className="mt-1 text-xs leading-6 text-neutral-500">
          対応形式: {TOP_HERO_ALLOWED_LABEL}(1枚{TOP_HERO_MAX_FILE_SIZE / 1024 / 1024}MBまで)
        </p>
      </div>

      <ul className="mt-5 space-y-6">
        {items.map((item, index) => (
          <HeroItemCard
            key={item.imagePath}
            item={item}
            index={index}
            total={items.length}
            disabled={busy}
            onMove={(delta) => moveItem(index, delta)}
            onRemove={() => removeItem(item.imagePath)}
            onReplace={(file) => void replaceFile(item.imagePath, file)}
            onChange={(patch) => updateItem(item.imagePath, patch)}
          />
        ))}
      </ul>

      {items.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-5 text-sm leading-7 text-neutral-500">
          写真は登録されていません。公開ページには、緑の背景とクラブ名が表示されます。
        </p>
      ) : null}

      <div className="mt-6 space-y-3">
        {items.length < TOP_HERO_MAX_IMAGES ? (
          <div>
            <label
              htmlFor={addInputId}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-green-700 px-5 py-3 text-sm font-bold text-green-700 hover:bg-green-50 ${
                busy ? "pointer-events-none opacity-50" : ""
              }`}
            >
              写真を追加する
            </label>
            <input
              id={addInputId}
              type="file"
              accept={TOP_HERO_ALLOWED_TYPES.join(",")}
              multiple
              disabled={busy}
              className="sr-only"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = ""; // 同じファイルを続けて選べるようにする
                void addFiles(files); // 追加の処理関数
              }}
            />
          </div>
        ) : (
          <p className="text-sm text-neutral-500">最大{TOP_HERO_MAX_IMAGES}枚に達しています。</p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void save()} // 保存の処理関数
            disabled={busy || !dirty}
            className="min-h-11 rounded-lg bg-blue-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status.kind === "saving" ? "保存中..." : "保存して公開に反映する"}
          </button>
          {dirty ? <span className="text-sm font-bold text-amber-700">未保存の変更があります</span> : null}
        </div>

        <div aria-live="polite" className="min-h-6 text-sm font-bold">
          {status.kind === "uploading" ? <p className="text-neutral-600">アップロード中です…</p> : null}
          {status.kind === "success" ? <p className="text-emerald-700">{status.message}</p> : null}
          {status.kind === "error" ? (
            <p role="alert" className="text-red-700">
              {status.message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** 写真1枚のカードの入力。 */
type CardProps = {
  item: EditItem; // 編集中の写真
  index: number; // 表示順の番号(0始まり)
  total: number; // 写真の総数
  disabled: boolean; // 処理中か
  onMove: (delta: -1 | 1) => void; // 順番を動かす
  onRemove: () => void; // 一覧から外す
  onReplace: (file: File) => void; // 差し替える
  onChange: (patch: Partial<EditItem>) => void; // 内容を変える
};

/**
 * 写真1枚のカード(説明・差し替え・削除・並べ替え・位置の調整・プレビュー)。
 * @param props 写真と操作。
 * @returns カード。
 */
function HeroItemCard({ item, index, total, disabled, onMove, onRemove, onReplace, onChange }: CardProps) {
  const [device, setDevice] = useState<Device>("mobile"); // 調整中の端末
  const altId = useId();
  const replaceId = useId();
  const focal = item[device]; // 調整中の端末の位置

  return (
    <li className="rounded-2xl border border-neutral-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-black text-neutral-900">
          {index + 1}枚目{item.staged ? <span className="ml-2 text-xs font-bold text-amber-700">(未保存)</span> : null}
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onMove(-1)} // 1つ上へ
            disabled={disabled || index === 0}
            aria-label={`${index + 1}枚目を上へ`}
            className="min-h-11 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-bold disabled:opacity-40"
          >
            上へ
          </button>
          <button
            type="button"
            onClick={() => onMove(1)} // 1つ下へ
            disabled={disabled || index === total - 1}
            aria-label={`${index + 1}枚目を下へ`}
            className="min-h-11 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-bold disabled:opacity-40"
          >
            下へ
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("この写真を一覧から外します。「保存」を押すまで、公開ページは変わりません。よろしいですか？")) {
                onRemove();
              }
            }}
            disabled={disabled}
            className="min-h-11 rounded-lg border border-red-300 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-40"
          >
            削除
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor={altId} className="block text-sm font-bold text-neutral-700">
            画像の説明(任意。読み上げや、画像が表示できないときに使われます)
          </label>
          <input
            id={altId}
            type="text"
            value={item.imageAlt}
            maxLength={TOP_HERO_ALT_MAX_LENGTH}
            onChange={(event) => onChange({ imageAlt: event.target.value })}
            placeholder="例：体育館で練習している子どもたち"
            className="mt-2 w-full rounded-lg border border-neutral-300 px-4 py-3"
          />
        </div>

        <div>
          <label htmlFor={replaceId} className="block text-sm font-bold text-neutral-700">
            写真を差し替える
          </label>
          <input
            id={replaceId}
            type="file"
            accept={TOP_HERO_ALLOWED_TYPES.join(",")}
            disabled={disabled}
            className="mt-2 w-full rounded-lg border border-neutral-300 px-4 py-3"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = ""; // 同じファイルを続けて選べるようにする
              if (file) {
                onReplace(file);
              }
            }}
          />
        </div>

        <FocalEditor
          item={item}
          device={device}
          onDeviceChange={setDevice}
          focal={focal}
          disabled={disabled}
          onFocalChange={(next) => onChange({ [device]: next })}
        />
      </div>
    </li>
  );
}

/** 位置の調整の入力。 */
type FocalProps = {
  item: EditItem; // 編集中の写真
  device: Device; // 調整中の端末
  onDeviceChange: (device: Device) => void; // 端末を切り替える
  focal: { x: number; y: number }; // 調整中の端末の位置
  disabled: boolean; // 処理中か
  onFocalChange: (focal: { x: number; y: number }) => void; // 位置を変える
};

/**
 * 写真の表示の中心を決める操作と、スマホ・PCのプレビュー。
 * 写真の上を押す(またはなぞる)と、その点が中心になる。キーボードでは、スライダーで調整できる。
 * @param props 写真と位置。
 * @returns 位置の調整の画面。
 */
function FocalEditor({ item, device, onDeviceChange, focal, disabled, onFocalChange }: FocalProps) {
  const draggingRef = useRef(false); // なぞっている最中か
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null); // 【追加】写真の元の大きさ(表示範囲の計算用)
  const xId = useId();
  const yId = useId();
  // 公開画面と同じ縦横比(固定背景のときは、画面全体に写真が表示されるので、画面の形)
  const previewAspect = TOP_HERO_FIXED_BACKGROUND ? TOP_HERO_BACKGROUND_PREVIEW_ASPECT : TOP_HERO_ASPECT;

  /** 【追加】調整中の端末の、表示枠の縦横比(横÷縦)。例: "9 / 16" → 0.5625 */
  const [frameW, frameH] = previewAspect[device].split("/").map((value) => Number(value.trim())); // 枠の横・縦の比
  const frameRatio = frameW / frameH; // 枠の縦横比
  const imageRatio = naturalSize ? naturalSize.width / naturalSize.height : null; // 写真の縦横比
  // 【追加】公開画面で見える範囲(写真全体に対する割合)。写真が枠より横長なら左右が、縦長なら上下が切り取られる
  const visible =
    imageRatio === null
      ? null
      : imageRatio > frameRatio
        ? { widthRate: frameRatio / imageRatio, heightRate: 1 }
        : { widthRate: 1, heightRate: imageRatio / frameRatio };
  const canMoveX = visible !== null && visible.widthRate < 0.995; // 【追加】左右に動かせるか
  const canMoveY = visible !== null && visible.heightRate < 0.995; // 【追加】上下に動かせるか

  /**
   * 押した位置から、中心の位置(%)を求める。
   * @param event ポインターのイベント。
   */
  function pick(event: PointerEvent<HTMLDivElement>) { // 位置の決定関数
    const rect = event.currentTarget.getBoundingClientRect(); // 写真の表示範囲
    const x = Math.min(100, Math.max(0, Math.round(((event.clientX - rect.left) / rect.width) * 100)));
    const y = Math.min(100, Math.max(0, Math.round(((event.clientY - rect.top) / rect.height) * 100)));
    onFocalChange({ x, y });
  }

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
      <p className="text-sm font-bold text-neutral-700">表示の中心を調整する</p>
      <div role="group" aria-label="調整する端末" className="flex gap-2">
        {(["mobile", "desktop"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onDeviceChange(value)} // 端末を切り替えるコールバック
            aria-pressed={device === value}
            className={`min-h-11 rounded-lg border px-4 py-2 text-sm font-bold ${
              device === value ? "border-green-700 bg-green-700 text-white" : "border-neutral-300 bg-white text-neutral-700"
            }`}
          >
            {value === "mobile" ? "スマホ" : "PC"}
          </button>
        ))}
      </div>
      <p className="text-xs leading-6 text-neutral-600">
        下の写真の「見せたい場所」を押す(または、なぞる)と、その場所が中心に来るように表示されます。
        明るく見えている四角が、公開ページで表示される範囲です。
      </p>
      {/* 【追加】動かせない向きがあるときの説明 */}
      {visible !== null && !canMoveX && !canMoveY ? (
        <p className="text-xs leading-6 text-amber-700">
          この写真は、{device === "mobile" ? "スマホ" : "PC"}の表示枠とほぼ同じ形のため、位置を変えても見え方は変わりません。
        </p>
      ) : visible !== null && !canMoveX ? (
        <p className="text-xs leading-6 text-amber-700">
          この写真は、{device === "mobile" ? "スマホ" : "PC"}では、左右には動かせません(上下だけ変わります)。
        </p>
      ) : visible !== null && !canMoveY ? (
        <p className="text-xs leading-6 text-amber-700">
          この写真は、{device === "mobile" ? "スマホ" : "PC"}では、上下には動かせません(左右だけ変わります)。
        </p>
      ) : null}

      <div
        className="relative max-w-md touch-none overflow-hidden rounded-lg border border-neutral-300 bg-neutral-200"
        onPointerDown={(event) => {
          if (disabled) {
            return;
          }
          draggingRef.current = true;
          event.currentTarget.setPointerCapture(event.pointerId); // 指が外れても追従させる
          pick(event);
        }}
        onPointerMove={(event) => {
          if (draggingRef.current) {
            pick(event);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        {/* 元の写真全体(切り取られる前の姿)を、そのまま見せる */}
        <Image
          src={item.imageUrl}
          alt=""
          width={800}
          height={600}
          unoptimized
          draggable={false}
          onLoad={(event) =>
            setNaturalSize({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          } // 【追加】写真の元の大きさを記録する
          className="block h-auto w-full select-none"
        />
        {/* 【追加】公開ページで見える範囲(外側は暗くする) */}
        {visible !== null ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
            style={{
              width: `${visible.widthRate * 100}%`,
              height: `${visible.heightRate * 100}%`,
              left: `${(100 - visible.widthRate * 100) * (focal.x / 100)}%`,
              top: `${(100 - visible.heightRate * 100) * (focal.y / 100)}%`,
            }}
          />
        ) : null}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-green-600/70 shadow-[0_0_0_2px_rgba(0,0,0,0.5)]"
          style={{ left: `${focal.x}%`, top: `${focal.y}%` }}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={xId} className="block text-xs font-bold text-neutral-700">
            左右の位置({focal.x}%)
          </label>
          <input
            id={xId}
            type="range"
            min={0}
            max={100}
            value={focal.x}
            disabled={disabled || !canMoveX}
            onChange={(event) => onFocalChange({ x: Number(event.target.value), y: focal.y })}
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label htmlFor={yId} className="block text-xs font-bold text-neutral-700">
            上下の位置({focal.y}%)
          </label>
          <input
            id={yId}
            type="range"
            min={0}
            max={100}
            value={focal.y}
            disabled={disabled || !canMoveY}
            onChange={(event) => onFocalChange({ x: focal.x, y: Number(event.target.value) })}
            className="mt-1 w-full"
          />
        </div>
      </div>

      <div>
        <p className="text-xs font-bold text-neutral-700">公開ページでの見え方(プレビュー)</p>
        <div className="mt-2 flex min-w-0 flex-wrap items-end gap-4">
          <PreviewFrame
            label="スマホ"
            widthPx={150}
            aspect={previewAspect.mobile}
            item={item}
            position={item.mobile}
          />
          <PreviewFrame
            label="PC"
            widthPx={320}
            aspect={previewAspect.desktop}
            item={item}
            position={item.desktop}
          />
        </div>
      </div>
    </div>
  );
}

/** プレビュー枠の入力。 */
type PreviewProps = {
  label: string; // 端末の名前
  widthPx: number; // プレビューの幅(px)
  aspect: string; // 縦横比(公開画面と同じ値)
  item: EditItem; // 編集中の写真
  position: { x: number; y: number }; // その端末の中心位置(%)
};

/**
 * 公開画面と同じ縦横比・切り取り方(cover + 中心位置)のプレビュー。
 * @param props 端末ごとの設定。
 * @returns プレビュー枠。
 */
function PreviewFrame({ label, widthPx, aspect, item, position }: PreviewProps) {
  const style: CSSProperties = { width: widthPx, maxWidth: "100%", aspectRatio: aspect }; // 狭い画面では、枠からはみ出さないよう縮める
  return (
    <figure className="min-w-0 max-w-full">
      <div className="relative overflow-hidden rounded-md border border-neutral-300 bg-green-800" style={style}>
        <Image
          src={item.imageUrl}
          alt=""
          fill
          unoptimized
          className="object-cover"
          style={{ objectPosition: `${position.x}% ${position.y}%` }}
        />
      </div>
      <figcaption className="mt-1 text-center text-xs text-neutral-600">{label}</figcaption>
    </figure>
  );
}
