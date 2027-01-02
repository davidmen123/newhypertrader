begin;
alter table public.spot_journal drop constraint if exists spot_journal_kind_check;
alter table public.spot_journal add constraint spot_journal_kind_check check (kind in ('holding','operation','review','image'));
commit;
