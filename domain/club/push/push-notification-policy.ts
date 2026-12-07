// domain/club/push/push-notification-policy.ts
// 通知(Web Push)を送るかの判定・通知の文面・送信結果の分類・再送の間隔を決める純粋関数

/** 通知の対象の種類。 */
export type PushContentType = "EVENT" | "NOTICE";

/** 通知のきっかけ。CREATED=新規公開、UPDATED=公開済みの内容変更。 */
export type PushNotificationKind = "CREATED" | "UPDATED";

/** 変更の比較に使える値の型。 */
export type ComparableValue =
  | string
  | number
  | boolean
  | Date
  | null
  | undefined
  | readonly string[];

/** 保存前後で比較する、内容と対象の項目。 */
export type ComparableContent = Readonly<Record<string, ComparableValue>>;

/**
 * 1つの値を、比較用の文字列へ正規化する。
 * 空文字とnullは同じ扱い、配列は並び順を無視、日時は時刻の値で比べる。
 * @param value 比較する値
 * @returns 比較用の文字列
 */
function normalizeComparable(value: ComparableValue): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (value instanceof Date) {
    return `d:${value.getTime()}`;
  }
  if (Array.isArray(value)) {
    return `a:${[...value].sort().join(",")}`; // 並べ替えて結合(順序の違いを無視)
  }
  if (typeof value === "string") {
    const trimmed = value.trim(); // 前後の空白を除いた文字列
    return trimmed === "" ? "null" : `s:${trimmed}`;
  }
  return `p:${String(value)}`;
}

/**
 * 保存の前後で、内容または対象が実際に変わったかを判定する。
 * @param before 保存前の項目
 * @param after 保存後(今回保存する)の項目
 * @returns 1つでも変わっていればtrue
 */
export function hasPushRelevantChange(
  before: ComparableContent,
  after: ComparableContent,
): boolean {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]); // 全項目名
  for (const key of keys) {
    if (normalizeComparable(before[key]) !== normalizeComparable(after[key])) {
      return true;
    }
  }
  return false;
}

/**
 * 保存の結果から、通知を送るかと、そのきっかけを決める。
 * - 保存後に公開状態でなければ、送らない(下書き保存)。
 * - 下書き→公開は新規公開、公開済みの編集は内容・対象が変わった場合だけ。
 * 未読チェックの有無は条件に使わない。
 * @param input.beforeStatus 保存前の状態(新規作成ならnull)
 * @param input.afterStatus 保存後の状態
 * @param input.changed 内容または対象が変わったか(新規作成・下書きからの公開では使わない)
 * @returns 通知のきっかけ、送らない場合はnull
 */
export function decidePushNotificationKind(input: {
  beforeStatus: "DRAFT" | "PUBLISHED" | null;
  afterStatus: "DRAFT" | "PUBLISHED";
  changed: boolean;
}): PushNotificationKind | null {
  if (input.afterStatus !== "PUBLISHED") {
    return null;
  }
  if (input.beforeStatus !== "PUBLISHED") {
    return "CREATED";
  }
  return input.changed ? "UPDATED" : null;
}

/** 通知の内容(画面に表示する文字と移動先)。 */
export type PushPayload = {
  title: string; // 通知の見出し(固定文面。アプリ名はスマホが「from ○○」と付けるため、含めない)
  body: string; // 通知の本文(空。投稿の題名・本文は載せない)
  url: string; // 移動先(クラブアプリ内の詳細画面のパス)
  tag: string; // 同じ投稿の通知をまとめる印
};

/**
 * 通知の内容を作る。ロック画面に出るため、固定の短い文面にし、個人情報や投稿の本文は含めない。
 * @param input.contentType 対象の種類
 * @param input.kind 通知のきっかけ
 * @param input.clubSlug クラブのslug
 * @param input.contentId イベントまたはお知らせのID
 * @returns 通知の内容
 */
export function buildPushPayload(input: {
  contentType: PushContentType;
  kind: PushNotificationKind;
  clubSlug: string;
  contentId: string;
}): PushPayload {
  const isEvent = input.contentType === "EVENT";
  const label = isEvent ? "イベント" : "お知らせ"; // 対象の呼び名
  const body =
    input.kind === "CREATED"
      ? `新しい${label}が公開されました`
      : `${label}が更新されました`;
  const section = isEvent ? "events" : "notice"; // 画面のパスの区分
  return {
    title: body, // 【修正】クラブ名は入れない(スマホが付ける「from アプリ名」と重複するため)
    body: "",
    url: `/club/${encodeURIComponent(input.clubSlug)}/${section}/${encodeURIComponent(input.contentId)}`,
    tag: `${input.contentType.toLowerCase()}:${input.contentId}`,
  };
}

/** 送信結果の分類。 */
export type PushSendOutcome =
  | "GONE" // 端末の登録が失効(404・410)。登録を削除する
  | "PERMANENT" // 再送しても成功しない(400・413)
  | "RETRY"; // 一時的な失敗。後で再送する

/**
 * プッシュサービスの応答コードから、扱いを決める。
 * 一時的な失敗(通信エラー・429・5xx・設定の問題になり得る401/403)では、登録を削除しない。
 * @param statusCode 応答コード(通信エラーなどコードがない場合はundefined)
 * @returns 扱いの分類
 */
export function classifyPushSendError(statusCode: number | undefined): PushSendOutcome {
  if (statusCode === 404 || statusCode === 410) {
    return "GONE";
  }
  if (statusCode === 400 || statusCode === 413) {
    return "PERMANENT";
  }
  return "RETRY";
}

/** 1通あたりの処理権の取得回数の上限(初回+再送)。 */
export const PUSH_MAX_ATTEMPTS = 5;

/** 再送までの間隔(ミリ秒)。1回目の失敗後から順に使う。 */
const RETRY_DELAYS_MS: readonly number[] = [
  5 * 60 * 1000,
  15 * 60 * 1000,
  60 * 60 * 1000,
  6 * 60 * 60 * 1000,
];

/**
 * 失敗後、次に再送する時刻を決める。
 * @param attemptCount ここまでの処理権の取得回数(今回を含む)
 * @param now 現在時刻
 * @returns 次の送信時刻、上限に達した場合はnull(再送しない)
 */
export function computeNextPushAttemptAt(
  attemptCount: number,
  now: Date,
): Date | null {
  if (attemptCount >= PUSH_MAX_ATTEMPTS) {
    return null;
  }
  const index = Math.min(Math.max(attemptCount, 1), RETRY_DELAYS_MS.length) - 1; // 間隔の位置
  return new Date(now.getTime() + RETRY_DELAYS_MS[index]);
}
