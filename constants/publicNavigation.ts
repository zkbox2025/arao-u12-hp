//constants/publicNavigation.ts
//公開ページの遷移先のURL（ナビゲーション）を定義するファイル

export const publicNavigationItems = [
  {
    label: "トップページ",
    href: "/explore",
  },
  {
    label: "チーム紹介",
    href: "/about",
  },
    {
    label: "スタッフ紹介",
    href: "/staff",
  },
  {
    label: "指導方針",
    href: "/policy",
  },
  {
    label: "活動内容・費用",
    href: "/summary",
  },
  {
    label: "体験/見学の流れ",
    href: "/flow",
  },
   {
    label: "入会のご案内",
    href: "/join",
  },
  {
    label: "よくある質問",
    href: "/faq",
  },
  {
    label: "練習スケジュール変更",
    href: "/notice",
  },
  {
    label: "お問い合わせ",
    href: "/contact",
  },
  {
    label: "クラブ規約",
    href: "/term",
  },
] as const;




/**
 * 【修正】HPの公式InstagramのURL。フッターとドロワーのリンクが使う。
 * マルチテナント化のときは、Club.instagramUrl から取得する形へ移す。
 */
export const INSTAGRAM_URL = "https://www.instagram.com/arao_u12/";





