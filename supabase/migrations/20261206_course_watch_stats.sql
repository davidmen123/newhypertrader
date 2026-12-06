begin;
create table if not exists public.course_watch_stats (
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  watched_seconds bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (auth_user_id, lesson_id)
);
alter table public.course_watch_stats enable row level security;
revoke all on public.course_watch_stats from anon, authenticated;
grant all on public.course_watch_stats to service_role;
create or replace function public.course_add_watch_time(p_user uuid, p_lesson text, p_seconds integer)
returns void language sql security definer set search_path = '' as $$
  insert into public.course_watch_stats(auth_user_id, lesson_id, watched_seconds)
  values (p_user, p_lesson, p_seconds)
  on conflict (auth_user_id, lesson_id) do update set watched_seconds = public.course_watch_stats.watched_seconds + excluded.watched_seconds, updated_at = now();
$$;
revoke all on function public.course_add_watch_time(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.course_add_watch_time(uuid,text,integer) to service_role;
commit;
