# 公開HPのアクセス解析(GA4)運用書(第1段階)

目的:毎月、公開HPの訪問規模、どこから来たか、何を検索して見つけたかを確認する。
範囲:GA4の基本計測、Search Consoleの導入準備、専用URL、同意、テスト端末の除外。
**本番の操作(Google側の設定、Vercelの環境変数、デプロイ)は、操作ごとの明示承認が必要。ここに書いた手順は、承認の代わりにならない。**
プライバシーポリシーの改訂案は、`public-analytics-privacy-draft.md`(公開文面の確定は保留)。

## 1. 現在の状態(2026-12-16時点)
| 項目 | 状態 |
| --- | --- |
| コード | 実装済み。ただし、環境変数を設定するまで、**完全に無効**(同意の表示も、タグも出ない) |
| GA4(アカウント・プロパティ・測定ID) | 未作成(外部設定待ち) |
| Search Console | ドメインは未登録(確認済み)。外部設定待ち |
| 本番での確認 | 未実施 |

## 2. 調査の結果
- 既存のGA4・Googleタグ・GTM・Vercel Analytics・Speed Insightsは、コードにも `package.json` にもなかった。重複はない。
- 公開トップは `/explore`。`/`(`app/page.tsx`)は、`/explore` へ転送する。**転送で、承認済みの募集用UTMだけ引き継ぐ**ように変更した(以前は、すべてのクエリが消えた)。
- `www` の有無と転送は、Vercelのドメイン設定(コード外)のため、**未確認**。`APP_BASE_URL` と同じ `https://arao-u12-basketballclub.com` を正規とみなした。
- `app/sitemap.ts` は、公開ページ13件(`/`、`/explore`、`/contact`、`/session-application` を含む)を出す。秘密のURL(招待・確認・管理・会員)は含まない。`app/robots.ts` は、`/admin/` と `/api/` を除いて許可する。
- canonical(`alternates`)は、設定されていない。`/` と `/explore` のどちらも、sitemapに載っている(今回は変更しない)。
- CSPは、設定されていない(`next.config.ts` は、招待関連3経路のキャッシュ・リファラーだけ)。そのため、Googleのスクリプトの読み込みを妨げるヘッダーはない。将来CSPを入れるときは、`https://www.googletagmanager.com`(script)と `https://*.google-analytics.com`(connect)を許可する。
- プライバシーポリシー:HPには、お問い合わせ・体験申込フォーム内のモーダル(`components/form/PrivacyPolicyModal.tsx`)だけがあり、Cookie・アクセス解析の記載はない。アプリ用は `/club-legal/privacy`(別の文書)。

## 3. 計測の対象(ルート表)
| 区分 | パス | 計測 | 送るページ名 |
| --- | --- | --- | --- |
| 公開 | `/explore` | する | トップページ |
| 公開 | `/about` `/staff` `/policy` `/summary` `/flow` `/join` `/faq` `/notice` `/term` | する | 各固定名 |
| 公開 | `/notice/<ID>` | する(IDは送らず、`/notice/detail` に置き換え) | 練習スケジュール変更(詳細) |
| 公開(フォーム) | `/contact` `/session-application` | **しない**(第2段階で安全性を確認してから追加) | - |
| ルート | `/` | しない(`/explore` へ転送。UTMは引き継ぐ) | - |
| 管理 | `/admin/**` | しない | - |
| 会員アプリ | `/club/**` `/club-login` `/club-join/**` `/club-invitations/**` `/welcome` `/auth/**` `/platform/**` `/club-legal/**` | しない | - |
| その他・未知 | 上記以外すべて | しない(許可リスト方式) | - |

- 許可リストは、`lib/analytics/analytics-scope.ts` の1か所だけ。ページを増やすときは、ここに追加する。
- GA4のタグは、公開ページのレイアウト(`app/(public)/layout.tsx`)の中でだけ使う。会員アプリ・管理のレイアウトには、入れていない。
- 公開から会員・管理へ、サイト内リンク(フッターの管理者ログインなど)で移るときは、公開ページの部品が外れ、停止フラグ(`ga-disable-<測定ID>`)で、**読み込み済みのタグの送信も止める**。公開へ戻ると、再開する。
- 将来の月間レポート・PDF出力は、計測対象外(許可リストに入れない)。

## 4. 計測の条件(すべてそろったときだけ、GA4を読み込む)
1. `ANALYTICS_GA4_ENABLED=true`(既定は無効)
2. `ANALYTICS_GA4_MEASUREMENT_ID` が `G-` から始まる形式
3. `VERCEL_ENV=production`(Previewや開発では無効。`NODE_ENV` だけでは判定しない)
4. 現在のホストが `ANALYTICS_ALLOWED_HOSTS` に含まれる(localhost・LAN・一時トンネル・`*.vercel.app` は、書いても除外される)
5. 現在のページが、§3の許可リストにある
6. 本人が、解析に同意済み(6か月以内)
7. この端末が、テスト除外されていない

| 環境変数 | 用途 | 設定先 | 空の例 |
| --- | --- | --- | --- |
| `ANALYTICS_GA4_ENABLED` | 有効化(trueだけ有効) | Vercel Production | `ANALYTICS_GA4_ENABLED=` |
| `ANALYTICS_GA4_MEASUREMENT_ID` | GA4の測定ID(公開してよい値) | Vercel Production | `ANALYTICS_GA4_MEASUREMENT_ID=` |
| `ANALYTICS_ALLOWED_HOSTS` | 計測する本番ホスト(カンマ区切り) | Vercel Production | `ANALYTICS_ALLOWED_HOSTS=` |

- Preview・Developmentには設定しない。`npm run env:validate` は、有効なのに測定ID・ホストがない場合、形式が違う場合を、エラーにする。
- 環境変数は、Vercelで変更したあと、**再デプロイ**で反映される。

## 5. 同意の仕様
- 事前同意制。未選択・拒否のときは、Googleのスクリプト・解析用Cookie・計測の通信を、**一切発生させない**。後から遡って送らない(許可した時点の現在ページから)。
- 同意の表示は、画面の下に出る小さなパネル。「許可する」「許可しない」は、同じ見た目。選ばなくても、閲覧・申込はできる。
- ロゴのオープニング演出の再生中は、表示しない(終了後に出す)。
- 選択は、ブラウザーの `localStorage`(キー `arao-analytics-consent`)に保存。**6か月**で期限切れ→再確認。
- 変更・撤回:公開ページのフッターの「アクセス解析の設定」。撤回(許可しない)すると、(1)停止フラグで以後の送信を止める、(2)Googleに解析Cookieの利用停止を通知する、(3)`_ga` `_ga_<ID>` `_gid` `_gat*` Cookieを削除する(認証Cookie `sb-…` などは触らない)。
- 同意の保存ができない環境(プライベートモード等)では、そのページの表示中だけ選択を保持し、保存はされない。
- GA4の設定:`send_page_view:false`、`allow_google_signals:false`、`allow_ad_personalization_signals:false`、広告関連の同意は常に拒否、`cookie_expires`=183日、User-IDなし。

## 6. 送るデータ・送らないデータ
- 送る:`page_view`(各表示1回)の `page_location`(オリジン+固定パス+承認済みUTMだけ)、`page_title`(固定名)、`page_referrer`(外部はオリジンだけ。サイト内は直前の安全なURL)。ほかに、GA4が自動で付ける、端末・ブラウザの種類、概算の地域、言語、解析用Cookieの識別子。
- 送らない:クエリ(承認済みUTM以外)、ハッシュ、動的ID、画面の文字(お知らせの題名など)、氏名・連絡先・入力値、認証情報、会員・児童の情報。
- `page_view` は、各表示で、手動の1回だけ。次の操作では増えない:再描画、メニューの開閉、ページ内アンカー、写真の切り替え、スクロール。同じパスの再通知は、重複排除する。戻る・進むは、遷移として1回。
- **GA4側の設定(手作業・必須)**:拡張計測の「ブラウザの履歴イベントに基づくページの変更」を**オフ**にする(二重計測を防ぐ)。ほかの拡張計測(スクロール・離脱クリック・サイト内検索・動画・ファイルのダウンロード・フォームの操作)は、第2段階まで**オフ**を推奨。

## 7. テスト端末の除外(自分・父の端末)
- 有効にする:その端末のブラウザで、`https://arao-u12-basketballclub.com/explore?analytics_exclude=on` を開く(`localStorage` に保存。URLからクエリは消える)。
- 解除する:`…/explore?analytics_exclude=off` を開く。
- **ブラウザ単位**。別の端末・別のブラウザ・シークレットウィンドウ・サイトデータを消したあとは、再設定が必要。
- 除外中は、同意の表示・設定ボタンも出ず、何も送らない。本番デプロイ前から、同じURLで事前に有効化できる(デプロイ前は何も起きず、`localStorage` にだけ保存される)。
- 除外は、Google側のフィルタ(内部トラフィック)とは別。IPでの除外はしない。

## 8. Googleの設定手順(初めての人向け・手作業)
### 8.1 GA4
1. <https://analytics.google.com> に、クラブ運営用のGoogleアカウントでログインする。
2. 左下の「管理」→「アカウントを作成」。アカウント名:`ARAO U-12`(任意)。データ共有の設定は、必要最小限に(「Googleのプロダクトとサービス」などの共有は、オフを推奨。要確認)。
3. プロパティを作成。名称:`ARAO U-12 公開HP`、レポートのタイムゾーン:**日本**、通貨:日本円。業種・規模は、任意。
4. 「データストリーム」→「ウェブ」。URL:`https://arao-u12-basketballclub.com`、ストリーム名:`公開HP`。
5. 「拡張計測機能」:§6のとおり。**「ブラウザの履歴イベントに基づくページの変更」はオフ**。
6. ストリームの詳細に出る、`G-` から始まる**測定ID**を控える(公開してよい値。プロパティの数字のIDとは別)。
7. 「管理」→「データの収集と修正」→「データ保持」:**イベントデータの保持を14か月**に変更する(初期値は2か月。前年同月比のため)。
8. 「管理」→「データ収集」→「Googleシグナル」は**オフ**のまま。広告関連機能は使わない。
9. 「データストリーム」→対象のストリーム→「タグ付けの詳細設定」→「不要な参照を除外」に、自サイトのドメイン(`arao-u12-basketballclub.com`)を追加する(自己参照を避ける)。
10. Vercelの **Production** に、§4の3つの環境変数を設定→再デプロイ(承認が必要)。
11. 確認:§12の手順。

### 8.2 Search Console(ドメインプロパティ)
1. <https://search.google.com/search-console> →「プロパティを追加」→「ドメイン」→ `arao-u12-basketballclub.com`。
2. 表示される**TXTレコードの値を、そのままコピーする**(値は、この文書に書かない・推測しない)。
3. DNSの管理先を確認する(ドメインの契約先・ネームサーバー。Vercelで管理しているか、レジストラかは、コードから分からない=**未確認**)。管理画面で、ホスト名 `@`(ルート)、種類 `TXT`、値 = コピーした値、で追加する。
4. 反映を待って(数分〜最大72時間)、Search Consoleで「確認」を押す。
5. 「サイトマップ」→ `sitemap.xml` を送信する(`https://arao-u12-basketballclub.com/sitemap.xml`)。
6. 「URL検査」に `https://arao-u12-basketballclub.com/explore` を入れ、「インデックス登録をリクエスト」。
7. 見方:「検索パフォーマンス」→ 合計クリック数・合計表示回数・平均CTR・平均掲載順位、「クエリ」タブで検索語。データは、2〜3日遅れ。検索語は、少数のものは表示されない。
8. 第4段階で、APIから読むときは、サービスアカウントを、GA4・Search Consoleの両方に「閲覧者」として追加する(`sc-domain:ドメイン名` の形式で指定。鍵はVercelの環境変数にだけ入れる)。

## 9. 専用URL(募集の流入元の識別)
正規のトップ `https://arao-u12-basketballclub.com/explore`(転送を避けるため `/explore` を使う。`/?…` で渡しても、UTMは引き継がれる)。

| 用途 | source / medium / campaign / content | 完全なURL |
| --- | --- | --- |
| Instagramプロフィール | instagram / social / recruitment / bio | `https://arao-u12-basketballclub.com/explore?utm_source=instagram&utm_medium=social&utm_campaign=recruitment&utm_content=bio` |
| Instagramストーリーズ | instagram / social / recruitment / story | `https://arao-u12-basketballclub.com/explore?utm_source=instagram&utm_medium=social&utm_campaign=recruitment&utm_content=story` |
| LINE募集案内 | line / social / recruitment / invitation | `https://arao-u12-basketballclub.com/explore?utm_source=line&utm_medium=social&utm_campaign=recruitment&utm_content=invitation` |
| 募集チラシQR | flyer / qr / recruitment / print | `https://arao-u12-basketballclub.com/explore?utm_source=flyer&utm_medium=qr&utm_campaign=recruitment&utm_content=print` |
| 大会資料QR | tournament / qr / recruitment / program | `https://arao-u12-basketballclub.com/explore?utm_source=tournament&utm_medium=qr&utm_campaign=recruitment&utm_content=program` |

- この5つの組み合わせ**以外のUTMは、送らない**(誤字・手入力の値は、無視される)。値を増やすときは、`lib/analytics/analytics-url.ts` の `APPROVED_UTM_SETS` と、この表を、同時に更新する。
- 内部リンク・認証用リンク(招待・確認・ログイン)には、UTMを付けない。
- UTMが付いたURLを開いても、**同意する前**は何も送られない。UTMは、その同意をしたときに表示中のページのURLに付いている場合だけ、計測される(別のページへ移ってから同意すると、UTMは使えない)。
- 過去に配布したURL:コードからは、有無が分からない(**未確認**)。UTMなしで配布済みのものは、「直接・不明」や「参照元」に入る。作り直さず、そのまま使う。

## 10. 月次の確認手順(GA4)
「レポート」→「集客」→「トラフィック獲得」など。期間を、前月の1日〜末日にする。
| 見たいもの | 場所 |
| --- | --- |
| 合計ユーザー・新規ユーザー・セッション・表示回数 | レポート→概要 / 「ユーザー獲得」「エンゲージメント」 |
| セッションの参照元/メディア・キャンペーン | レポート→集客→トラフィック獲得(ディメンション:「セッションの参照元/メディア」「セッションのキャンペーン」) |
| 入口ページ | レポート→エンゲージメント→ランディングページ |
| デバイス | レポート→ユーザー→ユーザー属性・テクノロジー→「デバイスカテゴリ」 |

- 注意:数値は、**同意した人だけ**の集計。実際の訪問者数より少ない。申込・入会の実数は、DBなどの業務記録が正。
- 「(direct) / (none)」は、「直接」のほかに、参照元を取得できなかった場合(アプリ内ブラウザ・同意前に参照元を失った場合など)を含む。**「直接」と断定しない**。
- 合計ユーザーを、日別・経路別の合計から作らない(重複して数える)。画面の「合計」を使う。
- Search Consoleの数値(検索語・表示回数・クリック数・CTR・平均掲載順位)は、別の集計(Googleの検索結果での表示。同意とは無関係)。

## 11. 停止・切り戻し
| 目的 | 手順 | 効果 |
| --- | --- | --- |
| 計測を止める(最も簡単) | Vercelの `ANALYTICS_GA4_ENABLED` を空かfalseにして、再デプロイ | 同意の表示・設定ボタン・タグが、すべて出なくなる(新しい表示から)。保存済みの同意は残るが、無害 |
| すぐ止める(コード) | `lib/analytics/analytics-config.ts` の `resolveAnalyticsConfig` が `null` を返すようにする | 同上 |
| 完全に戻す | この段階のコミットを、Gitでrevert(`app/page.tsx` のUTM引き継ぎも戻る) | データ・DBへの影響なし |
| 個人の端末の除外 | §7 | その端末だけ |

- DBのmigration・保存は、ない。切り戻しで、データの復元は不要。
- 既に開いているページでは、再読み込みまで、読み込み済みのタグが残る。ただし、公開ページの外へ移る・撤回・除外のとき、停止フラグで送信は止まる。

## 12. テスト手順
1. 単体テスト:`npx vitest run lib/analytics`(設定の判定、許可リスト、URL・UTM・参照元の整形、同意・6か月、制御、重複防止、Cookie削除の対象)。
2. 実ブラウザの確認(Googleには送らない。Google側は、スクリプトが偽物に差し替える):
   1. 計測が有効な設定で、本番ビルドを起動する(開発サーバーと別のポートで)。`VERCEL_ENV=production ANALYTICS_GA4_ENABLED=true ANALYTICS_GA4_MEASUREMENT_ID=G-TEST123456 ANALYTICS_ALLOWED_HOSTS=analytics-test.example`。
   2. 無効な設定(例:`VERCEL_ENV=preview`)のアプリを、別のポートで起動する。
   3. `node scripts/verify-public-analytics.mjs <有効なポート> <無効なポート>`(`analytics-test.example` は、Chromiumの起動オプションで127.0.0.1へ向ける。DNS・hostsは変更しない)。
   - 確認する項目:未選択・拒否・許可・撤回、6か月の再確認、テスト除外、設定不足・Preview相当、許可しないホスト、公開↔対象外の往復、戻る・進む、UTM流入と転送、ダミーの機密文字列が通信に出ないこと、gtag.jsの読み込み失敗時もページが動くこと、スマホの表示。
3. 本番での確認(承認後・手作業):
   1. 公開後、自分の端末の除外を**解除**して(§7の off)、`/explore?utm_source=instagram&utm_medium=social&utm_campaign=recruitment&utm_content=bio` を開く。
   2. 同意の表示→「許可する」。GA4の「レポート」→「リアルタイム」で、1件のページビュー(`トップページ`)と、参照元・キャンペーンが出るか見る。
   3. メニューで別のページへ移り、遷移ごとに1件ずつ増えるか(重複していないか)を見る。重複する場合は、§6の拡張計測の設定を再確認する。
   4. 「管理」→「DebugView」でも確認できる。確認後、自分の端末を、再び除外する。
   5. 「許可しない」で、新しい通信が出ないことを、ブラウザの開発者ツール(ネットワーク)で確認する。

## 13. 既知の制限・未確認
- **未確認(実際のGoogleでは、試していない)**:GA4のリアルタイム・DebugViewでの表示、`page_referrer` を空文字で送ったときの扱い、拡張計測の「履歴イベント」をオフにしたときの二重計測の有無、Cookie `_ga_<ID>` の実際の名前・属性(削除の対象は、パターンで指定)。
- 同意前にページを移ると、最初のページのUTM・外部参照元は、使えない(同意した時点で、そのページのURLに付いている場合だけ、取得)。
- 別のページへ移ってから同意した場合、その時点の外部参照元は、取得しない(サイト内の参照元になる)。
- 同意の保存は、ブラウザ単位。別の端末・ブラウザでは、再度の選択が必要。
- 在来の挙動の注意(今回の変更とは無関係):トップで「ページ内メニュー」(アンカー)を押したあとで、別のページへ移り、「戻る」を押すと、URLは `/explore#…` に戻るが、**画面の中身が前のページのまま**になることがある(アナリティクスを無効にした状態でも再現した。Next.js 16.2.6 の、手動のハッシュ履歴の扱いの可能性。未調査・未修正)。
- お問い合わせ・体験申込フォームは、第2段階まで計測しない。
- Search Consoleの確認用TXTの値は、Search Consoleが出す。この文書・コードには、書いていない。
