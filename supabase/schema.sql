-- New Year Together 2027 — private two-person celebration.
-- Run once against the dedicated Supabase project.

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 24),
  message text not null check (char_length(message) between 1 and 240),
  created_at timestamptz not null default now()
);

alter table public.wishes enable row level security;

-- Wishes are visible only to the synthetic couple account authenticated by
-- the server-side party-gate Edge Function.
revoke all on table public.wishes from anon;
grant select, insert on table public.wishes to authenticated;

drop policy if exists "Anyone can read celebration wishes" on public.wishes;
drop policy if exists "Anyone can add a celebration wish" on public.wishes;
drop policy if exists "Couple can read private wishes" on public.wishes;
drop policy if exists "Couple can add private wishes" on public.wishes;

create policy "Couple can read private wishes"
  on public.wishes
  for select
  to authenticated
  using (((select auth.jwt()) ->> 'email') = 'couple-room@new-year-together.invalid');

create policy "Couple can add private wishes"
  on public.wishes
  for insert
  to authenticated
  with check (
    ((select auth.jwt()) ->> 'email') = 'couple-room@new-year-together.invalid'
    and char_length(name) between 1 and 24
    and char_length(message) between 1 and 240
  );

-- Realtime private-room policies. Clients must join with private: true.
drop policy if exists "Couple room can receive realtime messages" on realtime.messages;
drop policy if exists "Couple room can send realtime messages" on realtime.messages;

create policy "Couple room can receive realtime messages"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() = 'new-year-together-2027-private'
    and ((select auth.jwt()) ->> 'email') = 'couple-room@new-year-together.invalid'
  );

create policy "Couple room can send realtime messages"
  on realtime.messages
  for insert
  to authenticated
  with check (
    realtime.topic() = 'new-year-together-2027-private'
    and ((select auth.jwt()) ->> 'email') = 'couple-room@new-year-together.invalid'
  );
