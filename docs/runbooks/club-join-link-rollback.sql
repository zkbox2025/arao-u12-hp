-- docs/runbooks/club-join-link-rollback.sql
-- 参加リンク(J1)のmigrationの戻し(レビュー用。リポジトリのmigrationには入れない。本番では、承認後にだけ実行する)。
-- 対象:20261128000000_club_join_link、20261128010000_form_type_club_join_application
-- 使い捨てのDBで、適用 → 戻し → 確認を行った(2026-12-02)。本番では、未実行。
-- 申請・リンクの行が1件でもあれば、データを失わないよう、中止する(公開後は、前方修正を優先する)。
-- 【注意】戻したあとに、2つのmigrationを再適用すると、2本目が「enum label already exists」で失敗する(使い捨てのDBで確認)。
--         再適用の前に、承認者と、対処(2本目だけの手動の解決など)を決める。
-- FormTypeの値 CLUB_JOIN_APPLICATION は、PostgreSQLでは削除できないため、残る(使われなければ無害)。

BEGIN;

DO $$
BEGIN
    IF (SELECT count(*) FROM public."ClubJoinRequest") > 0
        OR (SELECT count(*) FROM public."ClubJoinLink") > 0 THEN
        RAISE EXCEPTION 'ClubJoin tables contain rows. Aborting rollback.'; -- 行があれば中止する
    END IF;
END
$$;

DROP TABLE public."ClubJoinRequest"; -- trigger・索引・外部キー・CHECKも、一緒に消える
DROP TABLE public."ClubJoinLink";
DROP TYPE public."ClubJoinRequestStatus";

-- 履歴を戻す(この2行だけ)。
DELETE FROM public._prisma_migrations
WHERE migration_name IN (
    '20261128000000_club_join_link',
    '20261128010000_form_type_club_join_application'
);

COMMIT;
