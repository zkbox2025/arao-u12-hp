// app/(club-app)/club/unread-badge/route.ts
// アプリのアイコンに出す未読バッジの数を返す(画面とService Workerから、ログインの情報で呼ばれる)

import {
  getUnreadBadgeCount,//未読バッジの数を合計する関数
} from "@/src/application/club/push/get-unread-badge-count";
import {
  createClient,//サーバー用のSupabaseクライアントを作る関数
} from "@/src/infrastructure/supabase/server";

/** 個人ごとの値なので、保存させない。 */
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

/**
 * ログイン中の利用者の未読数を返す。利用者は、サーバー側のログイン情報から決める。
 * 未ログイン・ログイン期限切れは401(数は返さない)。
 * @returns {count:number} または 401
 */
export async function GET(): Promise<Response> {
  try {
    const supabase = await createClient(); // サーバー用Supabaseクライアントを作る関数
    const { data, error } = await supabase.auth.getUser(); // ログイン中の利用者を取得するメソッド
    if (error || !data.user) {
      return Response.json({ count: null }, { status: 401, headers: NO_STORE_HEADERS }); // JSON応答の標準メソッド
    }
    const count = await getUnreadBadgeCount(data.user.id); // 未読の合計を数える関数
    return Response.json({ count }, { headers: NO_STORE_HEADERS });
  } catch {
    return Response.json({ count: null }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
