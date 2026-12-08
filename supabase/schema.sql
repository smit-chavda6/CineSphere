-- CineSphere: one row per signed-in person, holding their whole library.
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Running it again is safe.

create table if not exists public.libraries (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row Level Security: nobody can read or write a row unless a rule below allows it.
alter table public.libraries enable row level security;

drop policy if exists "Own library only" on public.libraries;
create policy "Own library only"
  on public.libraries
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Signed-in people may use the table (the rule above still limits them to their own row).
-- Visitors who are not signed in get nothing.
revoke all on public.libraries from anon;
grant select, insert, update, delete on public.libraries to authenticated;

-- "Delete my account": removes the signed-in person's account. Their library row goes with
-- it, because of "on delete cascade" above.
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
