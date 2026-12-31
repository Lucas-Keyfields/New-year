-- New Year Together 2027: shared public wish wall.
-- Run this in Supabase SQL Editor for the shared experience.
create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 24),
  message text not null check (char_length(message) between 1 and 240),
  created_at timestamptz not null default now()
);

alter table public.wishes enable row level security;

drop policy if exists "Anyone can read celebration wishes" on public.wishes;
create policy "Anyone can read celebration wishes"
  on public.wishes for select to anon, authenticated using (true);

drop policy if exists "Anyone can add a celebration wish" on public.wishes;
create policy "Anyone can add a celebration wish"
  on public.wishes for insert to anon, authenticated
  with check (char_length(name) between 1 and 24 and char_length(message) between 1 and 240);

grant select, insert on public.wishes to anon, authenticated;

-- Realtime Presence/Broadcast are enabled by Supabase Realtime channels.
-- Keep public wishes text-only; do not store private or sensitive information.
