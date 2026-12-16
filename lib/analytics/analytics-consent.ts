// lib/analytics/analytics-consent.ts
// 解析への同意の選択(許可・拒否)の保存形式と、6か月の期限の判定

import { addMonths } from "date-fns"; // 月を加算する関数(6か月後の期限の計算)

/** 【追加】同意の選択を保存する、ブラウザーのローカルストレージのキー。 */
export const ANALYTICS_CONSENT_STORAGE_KEY = "arao-analytics-consent";

/** 【追加】同意の選択の有効期間(月)。期限を過ぎたら、再確認する。 */
export const ANALYTICS_CONSENT_VALID_MONTHS = 6;

/** 【追加】同意の選択。granted=許可、denied=拒否。 */
export type AnalyticsConsentChoice = "granted" | "denied";

/** 【追加】同意の状態。unset=未選択(期限切れ・保存の破損を含む)。 */
export type AnalyticsConsentStatus = AnalyticsConsentChoice | "unset";

/**
 * 【追加】ローカルストレージへ保存する、同意の記録。
 */
type StoredConsent = {
  v: 1; // 保存形式の版
  choice: AnalyticsConsentChoice; // 選択
  decidedAt: string; // 選択した日時(ISO 8601)
};

/**
 * 【追加】同意の選択を、保存する文字列にする。
 * @param choice 選択(許可・拒否)。
 * @param now 選択した日時。
 * @returns 保存用のJSON文字列。
 */
export function serializeConsent(choice: AnalyticsConsentChoice, now: Date): string {
  const record: StoredConsent = { v: 1, choice, decidedAt: now.toISOString() }; // 保存する記録
  return JSON.stringify(record);
}

/**
 * 【追加】保存された文字列から、現在有効な同意の状態を求める。
 * 未保存・破損・不正な値・6か月を過ぎたものは、未選択(unset)として、再確認させる。
 * @param raw ローカルストレージの値(なければ null)。
 * @param now 現在の日時。
 * @returns 同意の状態。
 */
export function readConsentStatus(raw: string | null, now: Date): AnalyticsConsentStatus {
  if (!raw) {
    return "unset";
  }

  try {
    const parsed: unknown = JSON.parse(raw); // 保存された記録の解析
    if (typeof parsed !== "object" || parsed === null) {
      return "unset";
    }
    const record = parsed as Partial<StoredConsent>; // 型の確認前の記録
    if (record.v !== 1 || (record.choice !== "granted" && record.choice !== "denied")) {
      return "unset";
    }
    const decidedAt = new Date(record.decidedAt ?? ""); // 選択した日時
    if (Number.isNaN(decidedAt.getTime())) {
      return "unset";
    }
    const expiresAt = addMonths(decidedAt, ANALYTICS_CONSENT_VALID_MONTHS); // 6か月後の期限
    if (now.getTime() >= expiresAt.getTime() || decidedAt.getTime() > now.getTime() + 60_000) {
      return "unset"; // 期限切れ、または未来の日時(端末の時計の異常)
    }
    return record.choice;
  } catch {
    return "unset";
  }
}
