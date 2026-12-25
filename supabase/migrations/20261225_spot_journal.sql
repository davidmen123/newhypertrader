begin;
create table if not exists public.spot_journal (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('holding','operation','review')),
  data jsonb not null,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.spot_journal enable row level security;
revoke all on public.spot_journal from public, anon, authenticated;
grant all on public.spot_journal to service_role;
commit;
