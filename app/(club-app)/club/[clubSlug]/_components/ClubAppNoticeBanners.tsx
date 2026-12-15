// app/(club-app)/club/[clubSlug]/_components/ClubAppNoticeBanners.tsx
// 画面上部の案内の帯(ホーム画面への追加・通知の受け取り)のうち、1つだけを選んで表示する

"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  readAddToHomeScreenStatus,//保存してあるホーム画面の案内の状態を読む関数
  readLastShownLoginKey,//最後に表示したログインの印を読む関数
  shouldShowAddToHomeScreen,//ホーム画面の案内を表示するかを判定する関数
} from "@/domain/club/account/add-to-home-screen";
import {
  readPushDeviceSetting,//この端末・利用者の通知の意思を読む関数
} from "@/domain/club/push/push-device-setting";
import {
  readPushNoticeLastShownLoginKey,//通知の案内を最後に表示したログインの印を読む関数
  readPushNoticeStatus,//保存してある通知の案内の状態を読む関数
  shouldShowPushNotice,//通知の案内を表示するかを判定する関数
} from "@/domain/club/push/push-notice";

import {
  AddToHomeScreenNotice,//ホーム画面への追加を案内する帯のComponent
} from "./AddToHomeScreenNotice";
import {
  PushNotificationNotice,//通知の受け取りを案内する帯のComponent
} from "./PushNotificationNotice";

/**
 * 案内の帯のPropsの型。
 */
type Props = {
  userKey: string; // 利用者ごとの印(ハッシュ)
  loginKey: string; // ログインごとの印(ハッシュ)
  addToHomeScreenHelpHref: string; // ホーム画面への追加方法へのパス
  pushHelpHref: string; // 通知の設定方法へのパス
};

/** 表示する帯の種類。NONE=どちらも出さない。 */
type BannerKind = "NONE" | "ADD_TO_HOME_SCREEN" | "PUSH";

/**
 * ホーム画面のアプリとして開いているかを返す(matchMediaとiOSのnavigator.standalone)。
 * @returns ホーム画面のアプリとして開いていればtrue
 */
function detectStandalone(): boolean {
  const iosStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true; // iOS独自のプロパティを読む型アサーション（ホーム画面から開かれてるかを読み取る）
  return (
    iosStandalone ||
    window.matchMedia("(display-mode: standalone)").matches // 表示モード判定の標準メソッド
  );
}

/**
 * iPhone・iPad(iPadOSのデスクトップ表示を含む)かを返す。
 * @returns iPhone・iPadならtrue
 */
function detectIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) || // 正規表現の判定メソッド
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/**
 * 表示する帯を1つだけ選ぶ。window・保存領域は、画面表示後(effect)にだけ読む(SSRでは何も出さず、ちらつかない)。
 * - ホーム画面への追加を案内する場合は、通知の帯は出さない(同時に並べない)。
 * - ホーム画面のアプリとして開いている場合、追加の案内は不要なので出さない。
 * @param props.userKey 利用者ごとの印
 * @param props.loginKey ログインごとの印
 * @param props.addToHomeScreenHelpHref ホーム画面への追加方法へのパス
 * @param props.pushHelpHref 通知の設定方法へのパス
 */
export function ClubAppNoticeBanners({
  userKey,
  loginKey,
  addToHomeScreenHelpHref,
  pushHelpHref,
}: Props) {
  const [kind, setKind] = useState<BannerKind>("NONE"); // 表示する帯を持つhook

  useEffect(() => { // 画面表示後に、端末の状況から帯を選ぶhook
    let next: BannerKind = "NONE";
    try {
      const storage = window.localStorage; // ブラウザー保存領域
      const standalone = detectStandalone(); // ホーム画面のアプリかの判定関数
      const addDue =
        !standalone &&
        shouldShowAddToHomeScreen( // ホーム画面の案内の表示判定
          readAddToHomeScreenStatus(storage, userKey), // 状態を読む関数
          readLastShownLoginKey(storage, userKey), // 表示済みの印を読む関数
          loginKey,
        );
      if (addDue) {
        next = "ADD_TO_HOME_SCREEN"; // ホーム画面の案内を優先する
      } else if (
        shouldShowPushNotice({ // 通知の案内の表示判定
          isStandalone: standalone,
          isIos: detectIos(), // iPhoneかの判定関数
          pushSupported:
            "serviceWorker" in navigator &&
            "PushManager" in window &&
            "Notification" in window,
          permission:
            "Notification" in window ? Notification.permission : null,
          setting: readPushDeviceSetting(storage, userKey), // 通知の意思を読む関数
          status: readPushNoticeStatus(storage, userKey), // 状態を読む関数
          lastShownLoginKey: readPushNoticeLastShownLoginKey(storage, userKey), // 表示済みの印を読む関数
          currentLoginKey: loginKey,
        })
      ) {
        next = "PUSH";
      }
    } catch {
      next = "NONE"; // 保存領域が使えない場合は、どちらも出さない
    }
    queueMicrotask(() => setKind(next)); // 非同期実行の標準関数 / 表示状態を更新する関数
  }, [userKey, loginKey]);

  if (kind === "ADD_TO_HOME_SCREEN") {
    return (
      <AddToHomeScreenNotice
        userKey={userKey}
        loginKey={loginKey}
        helpHref={addToHomeScreenHelpHref}
      />
    );
  }
  if (kind === "PUSH") {
    return (
      <PushNotificationNotice
        userKey={userKey}
        loginKey={loginKey}
        helpHref={pushHelpHref}
      />
    );
  }
  return null;
}
