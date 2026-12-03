-- Member subsystem only; does not change the original site's database or tables.
begin;
create table if not exists public.course_members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null unique check (email = lower(trim(email))),
  member_number text not null unique default ('PNL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))),
  role text not null default 'member' check (role in ('admin','member')),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.course_progress (
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null check (lesson_id ~ '^[0-9]{2,6}$'),
  position double precision not null default 0 check (position >= 0 and position < 86400),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(auth_user_id, lesson_id)
);
create table if not exists public.course_rate_limits (
  key text not null,
  bucket bigint not null,
  hits integer not null,
  created_at timestamptz not null default now(),
  primary key(key, bucket)
);
create table if not exists public.course_access_audit (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target_id uuid,
  created_at timestamptz not null default now()
);
alter table public.course_members enable row level security;
alter table public.course_progress enable row level security;
alter table public.course_rate_limits enable row level security;
alter table public.course_access_audit enable row level security;
revoke all on public.course_members, public.course_progress, public.course_rate_limits, public.course_access_audit from anon, authenticated;
grant select on public.course_members to authenticated;
grant select, insert, update on public.course_progress to authenticated;
grant all on public.course_members, public.course_progress, public.course_rate_limits, public.course_access_audit to service_role;
grant usage, select on sequence public.course_access_audit_id_seq to service_role;
drop policy if exists member_read_self on public.course_members;
create policy member_read_self on public.course_members for select to authenticated
  using (auth_user_id = (select auth.uid()) and revoked_at is null and (expires_at is null or expires_at > now()));
drop policy if exists progress_active_self on public.course_progress;
create policy progress_active_self on public.course_progress for all to authenticated
  using (auth_user_id = (select auth.uid()) and exists(select 1 from public.course_members m where m.auth_user_id = (select auth.uid()) and m.revoked_at is null and (m.expires_at is null or m.expires_at > now())))
  with check (auth_user_id = (select auth.uid()) and exists(select 1 from public.course_members m where m.auth_user_id = (select auth.uid()) and m.revoked_at is null and (m.expires_at is null or m.expires_at > now())));
-- Atomic shared limits work across Vercel instances. Only the server may call this RPC.
create or replace function public.course_take_rate_limit(p_key text, p_seconds integer, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_bucket bigint; v_hits integer;
begin
  if p_seconds < 1 or p_seconds > 86400 or p_max < 1 or length(p_key) > 100 then return false; end if;
  v_bucket := floor(extract(epoch from now()) / p_seconds)::bigint;
  insert into public.course_rate_limits(key,bucket,hits) values(p_key,v_bucket,1)
    on conflict(key,bucket) do update set hits=public.course_rate_limits.hits+1 returning hits into v_hits;
  delete from public.course_rate_limits where created_at < now() - interval '2 days';
  return v_hits <= p_max;
end $$;
revoke all on function public.course_take_rate_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.course_take_rate_limit(text,integer,integer) to service_role;
commit;
