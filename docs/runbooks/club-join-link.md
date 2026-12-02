# 会員の参加リンク(URL・QR・数字の承認) 運用書

設計:`docs/implementation/phases/member-join-link-plan.md`。
**本番の操作は、操作ごとの明示承認が必要。ここに書いた手順は、承認の代わりにならない。**

## 1. 日常の運用(OWNER)
1. 会員管理の「参加リンク」で、リンクを発行する(有効30日。再発行で、前のリンクは無効)。
2. 保護者へ、URLかQRを渡す。保護者は、名前・メール・パスワードで申請し、確認メールのボタンを押すと、6桁の数字が出る。
3. 保護者は、その数字を、運営へ、個別のトークで送る(グループには、書かない)。
4. 会員管理の「参加の承認待ち」で、LINEで届いた数字と、一覧の数字を見比べて、承認か却下を押す。
5. 承認すると、登録完了メールが届く。メールの失敗は、承認の直後に1回だけ、画面に出る(保存はされない)。届かなければ、直接伝える。

## 2. 整理(Cron `/api/cron/club-join-requests`)
- 1日1回(`vercel.json`。UTC 18:17 = 日本時間 3:17)。Vercel Hobbyプランの制限(毎時は不可)のため。`Authorization: Bearer <CRON_SECRET>` で認可する。
- 動作:
  - 数字の期限(7日)が過ぎた承認待ち → `EXPIRED`。Authユーザーは、削除しない。
  - メール確認の期限(24時間)が過ぎた申請 → `EXPIRED`。1回に100件まで。
  - 上の「確認前」の申請のAuthユーザーは、次をすべて満たすときだけ削除する。
    `AppUser`・`ClubMembership`・`PlatformAdmin` がない / `EXPIRED` 以外の申請がない /
    Authのメールが未確認 / 一度もログインしていない / idとメールが申請と一致。
- 応答は、件数だけ(`expiredAwaitingApprovalCount` `expiredUnconfirmedCount`
  `deletedAuthUserCount` `keptAuthUserCount`)。メール・ID・名前は、出さない。失敗は、固定の500。
- `keptAuthUserCount` が多い場合は、削除の条件に合わない人がいる。件数だけ見て、Authを手で消さない。
- 整理は1日1回のため、期限切れの申請が `EXPIRED` になるまで、最大で約1日かかる。期限の判定は画面側でも行うため、期限切れの申請は、その間も承認できない。

## 3. 困ったとき
| 症状 | 確認 |
| --- | --- |
| 確認メールが届かない | 迷惑メール。24時間を過ぎたら、期限切れになる。再申請(後続の機能。未実装)まで、運営が個別に案内する |
| 承認で「承認できません」 | 数字の期限切れ、すでに会員、メールの不一致(AppUserが別IDで存在)。DBの `ClubJoinRequest` の `status` を確認する(読み取りのみ) |
| 数字の重複 | クラブ内の承認待ちでは、重ならない。重なって見えたら、`status` を確認する |
| 承認前の本人が、ログインした | `/club/select` から、状況ページ(数字の表示)に進む。クラブの情報は、見えない |

## 4. 本番導入(J7。操作ごとに承認)
各行は、**承認を得てから**実行する。完了後に、結果だけを記録する(メール・ID・URL・接続先は、書かない)。
前提:本番は、`main` へのマージで、自動デプロイされる。**マイグレーションが先、マージ(デプロイ)が後。**
J3〜J5 は、すでに本番にデプロイ済み。マイグレーション未適用の間は、所属が0件の人が `/club/select` を開くと、エラーになり得る。

### 4.1 適用する内容(読んで確認済み。使い捨てDBで、本番と同じ26本の状態から適用して確認した)
| migration | 内容 | 既存への影響 |
| --- | --- | --- |
| `20261128000000_club_join_link` | `ClubJoinLink`・`ClubJoinRequest` と enum `ClubJoinRequestStatus` の追加。索引・部分一意索引・CHECK・trigger・外部キー。両テーブルは、RLSを有効にし、`anon`・`authenticated`・PUBLICの権限を剥奪する(policyなし) | 既存のテーブル・列・データは、変更しない。既存の関数(`enforce_same_club_reference`・`prevent_club_id_change`)を、新しいtriggerが使うだけ |
| `20261128010000_form_type_club_join_application` | `FormType` に値 `CLUB_JOIN_APPLICATION` を追加 | 値の追加のみ。既存の値・行は、変わらない。**この追加は、取り消せない**(PostgreSQLの制約。残っても無害) |

- 事前確認(書き込みなし)の結果:本番と同じ26本の状態のDBで、`migrate diff` の差分は、上の追加だけ(新規2テーブル・索引・enum・値の追加)。既存のテーブルの変更・削除は、含まれない。
- 適用の結果:`migrate deploy` で2本が成功。`migrate status` は最新、`migrate diff` は差分なし。`anon`・`authenticated` の権限は、既存の0件のまま、新しい2テーブルにも付かない。
- 戻し:[club-join-link-rollback.sql](club-join-link-rollback.sql)(行が1件でもあれば、中止する)。使い捨てDBで、適用 → 戻し → status(26本)を確認した。**再適用は、2本目が失敗する**(値が残るため)。

### 4.2 手順(承認が必要な操作に、★)
1. 【読取り★】本番のバックアップの確認:Supabaseの日次バックアップの最新の取得日時(管理画面)。必要なら、手動のバックアップ(`production-migration.md` の6章)。
2. 【読取り★】本番の `migrate status`(適用済みが26本で、未適用がこの2本だけ)。`production-migration.md` の5.1の表で判断する。出力の接続先は、共有しない。
3. 【読取り★】`migrate diff`(本番 → schema)の結果が、4.1の追加だけであること(drift がないこと)。
4. 【書込み★】`migrate deploy`(`production-migration.md` の8.2。**失敗しても再実行しない**)。
5. 【読取り】`migrate status` が最新。`ClubJoin*` の2テーブルが、RLS有効で、`anon`・`authenticated` に権限がないこと。既存HPの公開ページが表示されること(8.3の読取りの範囲)。
6. 【★】`main` へのマージ(= 自動デプロイ。`vercel.json` のCronを含む)。デプロイ後、Vercelで、Cronが登録されていること(`CRON_SECRET` は、確認済み)。
7. 【書込み★】試験用のアカウントで、申請 → 確認メール → 数字 → 承認 → 登録完了メール → ログインを、1回確認する。**実メールの送信を伴う**ため、宛先と回数を、承認前に決める。
8. 試験用の申請・会員・Authユーザーの後始末(対象を、承認前に決める)。
9. Cron:翌日以降に、Vercelのログで、200 と件数だけを確認する(`/api/cron/club-join-requests`。手動の実行は、★)。

- **接続先:** `.env.prod` の直接接続(IPv6のみ)は、IPv4の回線から届かない。session pooler(5432)を、そのターミナルだけに渡して使う(`DATABASE_URL="$変数" npx prisma ...`)。transaction pooler(6543)は使わない。

### 4.3 中止・戻しの判断
- 手順2・3で、想定外の履歴・差分があれば、適用しない。
- 手順4が失敗したら、再実行せず、`production-migration.md` の9.2で判断する。
- 適用後に不具合があり、まだデータがなければ、戻しSQLで戻せる(承認が必要)。**公開後(データがある)は、前方修正を優先する。**
- アプリの不具合は、Vercelの前のデプロイへのロールバックで戻す。マイグレーションは、追加のみのため、古いアプリと互換。

### 4.4 記録(結果だけ)
| 日付 | 操作 | 結果 | 実施者 |
| --- | --- | --- | --- |
| 2026-12-02 | 手順1:バックアップの確認(Pro。最新の日次 2026-12-01 16:31 UTC) | 確認済み(利用者の管理画面の報告) | 利用者 |
| 2026-12-02 | 手順2:`migrate status`(読取り。session pooler 5432) | 28本中、未適用は、この2本だけ | 利用者 |
| 2026-12-02 | 手順3:`migrate diff`(読取り。同上) | 追加のみ(新規2テーブル・索引・enum・値の追加)。`DROP` なし | 利用者 |
| 2026-12-02 | 手順4:`migrate deploy`(書込み。手動バックアップは不要と判断。session pooler 5432) | 2本とも成功。終了コード0。`migrate status` は最新、`migrate diff` は差分なし | 利用者 |
| 2026-12-02 | 手順5:SQL Editor(読取り) | 履歴2本とも `finished = true`。2テーブルとも RLS 有効、`anon`・`authenticated`・PUBLIC の権限0件、`has_table_privilege` は両方 false | 利用者 |
| (未実施) | 手順5の残り(既存HPの表示の目視)、手順6以降 | | |
