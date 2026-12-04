-- Preserve existing members' access; new grants explicitly choose entitlements.
begin;
alter table public.course_members add column if not exists access_live boolean not null default true;
alter table public.course_members add column if not exists access_series boolean not null default true;
commit;
