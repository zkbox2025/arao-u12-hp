// domain/club/push/unread-badge.ts
// アプリのアイコンに出す未読バッジの数の決め方(終了したイベントの扱い・表示する数の整え方)

/**
 * バッジの集計で使う、イベントの日時の型。
 */
export type BadgeEventTimes = {
  startAt: Date; // 開始日時
  endAt: Date | null; // 終了日時(未設定はnull。終日イベントは翌日0時の境界)
};

/**
 * イベントが終了済みかを判定する。終了済みの未読イベントは、バッジの数に含めない。
 * 終了日時があれば、それを過ぎたら終了。ない場合は、開始日時を過ぎたら終了とみなす。
 * @param event イベントの開始・終了日時
 * @param now 現在日時
 * @returns 終了済みならtrue
 */
export function isEventEndedForBadge(
  event: BadgeEventTimes,
  now: Date,
): boolean {
  const end = event.endAt ?? event.startAt; // 終了が未設定なら開始日時を基準にする
  return end.getTime() < now.getTime(); // UTCミリ秒値を取得するメソッド
}

/**
 * 複数クラブの未読数を合計し、表示できる整数(0以上)に整える。
 * @param counts クラブごとの未読数
 * @returns 合計の整数
 */
export function sumBadgeCount(counts: readonly number[]): number {
  return counts.reduce((total, count) => { // 配列を1つの値へ集約するメソッド
    return Number.isFinite(count) && count > 0
      ? total + Math.floor(count) // 小数を切り捨てる標準関数
      : total;
  }, 0);
}
