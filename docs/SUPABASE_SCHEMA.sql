-- DODEX Cloud Sync & Community Builds Schema (Supabase Free Tier)
-- Paste this into Supabase -> SQL Editor -> Run once.

create table if not exists public.dodex_cloud_saves (
  sync_key text primary key,
  updated_at timestamptz not null default now(),
  data jsonb not null
);

create table if not exists public.dodex_community_builds (
  id text primary key,
  author text not null,
  class_id int not null,
  level int not null default 200,
  title text not null,
  description text default '',
  visibility text not null default 'public',
  likes int not null default 0,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.dodex_cloud_saves enable row level security;
alter table public.dodex_community_builds enable row level security;

create policy "Allow sync_key read/write" on public.dodex_cloud_saves
  for all using (true) with check (true);

create policy "Allow public community builds read" on public.dodex_community_builds
  for select using (visibility = 'public');

create policy "Allow public community builds insert" on public.dodex_community_builds
  for insert with check (visibility = 'public');
