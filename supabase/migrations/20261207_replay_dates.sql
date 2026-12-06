create table if not exists public.course_replay_dates (
  lesson_id text primary key,
  broadcast_date date,
  updated_at timestamptz not null default now()
);
alter table public.course_replay_dates enable row level security;
revoke all on public.course_replay_dates from anon, authenticated;
grant all on public.course_replay_dates to service_role;
