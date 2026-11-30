-- 参加リンクからの申請(会員の参加リンク。設計: docs/implementation/phases/member-join-link-plan.md)の
-- 回数制限の記録(FormSubmissionLog)に使う、フォームの種類を追加する。値の追加のみ(既存データ・既存の値は変えない)。
ALTER TYPE "FormType" ADD VALUE 'CLUB_JOIN_APPLICATION';
