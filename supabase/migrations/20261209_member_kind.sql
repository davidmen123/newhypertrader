begin;
alter table public.course_members add column if not exists member_kind text not null default 'regular' check (member_kind in ('regular', 'gift'));
alter table public.course_members add column if not exists admin_note text;
commit;
