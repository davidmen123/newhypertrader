begin;
create table if not exists public.community_content (
  id integer primary key check (id = 1),
  draft jsonb not null default '{}'::jsonb,
  published jsonb not null default '{}'::jsonb,
  previous jsonb,
  revision integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.community_content enable row level security;
revoke all on public.community_content from public, anon, authenticated;
grant all on public.community_content to service_role;
insert into public.community_content (id) values (1) on conflict do nothing;
commit;
