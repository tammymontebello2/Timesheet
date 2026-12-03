-- Run this whole script in Supabase Dashboard > SQL Editor > New query.
-- Before running, replace both email placeholders in the final DO block with the
-- exact email addresses of the two users already listed under Authentication > Users.

create table if not exists public.timesheet_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.timesheet_settings (
  id smallint primary key check (id = 1),
  settings jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.timesheet_weeks (
  start_date date primary key,
  week_data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.timesheet_access enable row level security;
alter table public.timesheet_settings enable row level security;
alter table public.timesheet_weeks enable row level security;

-- A SECURITY DEFINER helper avoids recursive RLS checks on the allowlist table.
create or replace function public.is_timesheet_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.timesheet_access
    where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_timesheet_user() from public, anon;
grant execute on function public.is_timesheet_user() to authenticated;

 drop policy if exists "Users can read their own access row" on public.timesheet_access;
create policy "Users can read their own access row"
  on public.timesheet_access for select to authenticated
  using (user_id = (select auth.uid()));

 drop policy if exists "Approved users can read shared settings" on public.timesheet_settings;
create policy "Approved users can read shared settings"
  on public.timesheet_settings for select to authenticated
  using (public.is_timesheet_user());
drop policy if exists "Approved users can insert shared settings" on public.timesheet_settings;
create policy "Approved users can insert shared settings"
  on public.timesheet_settings for insert to authenticated
  with check (public.is_timesheet_user());
drop policy if exists "Approved users can update shared settings" on public.timesheet_settings;
create policy "Approved users can update shared settings"
  on public.timesheet_settings for update to authenticated
  using (public.is_timesheet_user()) with check (public.is_timesheet_user());

drop policy if exists "Approved users can read shared weeks" on public.timesheet_weeks;
create policy "Approved users can read shared weeks"
  on public.timesheet_weeks for select to authenticated
  using (public.is_timesheet_user());
drop policy if exists "Approved users can insert shared weeks" on public.timesheet_weeks;
create policy "Approved users can insert shared weeks"
  on public.timesheet_weeks for insert to authenticated
  with check (public.is_timesheet_user());
drop policy if exists "Approved users can update shared weeks" on public.timesheet_weeks;
create policy "Approved users can update shared weeks"
  on public.timesheet_weeks for update to authenticated
  using (public.is_timesheet_user()) with check (public.is_timesheet_user());
drop policy if exists "Approved users can delete shared weeks" on public.timesheet_weeks;
create policy "Approved users can delete shared weeks"
  on public.timesheet_weeks for delete to authenticated
  using (public.is_timesheet_user());

grant select on public.timesheet_access to authenticated;
grant select, insert, update on public.timesheet_settings to authenticated;
grant select, insert, update, delete on public.timesheet_weeks to authenticated;
revoke all on public.timesheet_access from anon;
revoke all on public.timesheet_settings from anon;
revoke all on public.timesheet_weeks from anon;

-- Allowlist exactly the two existing Auth users. Replace the two values below.
do $$
declare
  allowed_emails text[] := array['YOUR_EMAIL@example.com', 'HUSBAND_EMAIL@example.com'];
  matched_users integer;
begin
  select count(*) into matched_users
  from auth.users
  where lower(email) = any (select lower(unnest(allowed_emails)));

  if matched_users <> 2 then
    raise exception 'Expected to find exactly two existing Auth users for the supplied emails; found %. Check the email placeholders and Auth > Users.', matched_users;
  end if;

  insert into public.timesheet_access (user_id)
  select id from auth.users
  where lower(email) = any (select lower(unnest(allowed_emails)))
  on conflict (user_id) do nothing;
end;
$$;
