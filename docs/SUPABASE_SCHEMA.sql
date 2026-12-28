-- DODEX Cloud Sync & Community Builds Schema (Supabase Free Tier)
-- Colle ce fichier dans Supabase -> SQL Editor -> Run.
-- Il peut être relancé sans perdre de données : relance-le si tu l'avais installé avant la 2.14.

create table if not exists public.dodex_cloud_saves (
  sync_key text primary key,
  updated_at timestamptz not null default now(),
  data jsonb not null
);

-- Change à chaque écriture : DODEX voit ainsi qu'un autre PC a sauvegardé entre-temps.
alter table public.dodex_cloud_saves
  add column if not exists revision uuid not null default gen_random_uuid();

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

-- Sauvegardes : aucun accès direct à la table. Il faut passer par les deux fonctions
-- ci-dessous, qui ne touchent qu'à la ligne dont on connaît la clé exacte.
drop policy if exists "Allow sync_key read/write" on public.dodex_cloud_saves;
revoke all on table public.dodex_cloud_saves from public, anon, authenticated;

create or replace function public.dodex_load_save(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('data', s.data, 'updated_at', s.updated_at, 'revision', s.revision)
  from public.dodex_cloud_saves s
  where s.sync_key = p_key;
$$;

-- p_expected : révision que ce PC connaît. Si le Cloud en a une autre, rien n'est écrit.
-- p_legacy_key : ancienne sauvegarde en clair du même code, supprimée une fois remplacée.
create or replace function public.dodex_store_save(
  p_key text,
  p_data jsonb,
  p_expected uuid default null,
  p_legacy_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_save record;
  new_revision uuid := gen_random_uuid();
begin
  if p_key is null or p_key !~ '^v3:[0-9a-f]{64}$' then
    raise exception 'invalid key';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or not (p_data ? 'cipher') then
    raise exception 'encrypted data required';
  end if;
  if octet_length(p_data::text) > 20000000 then
    raise exception 'save too large';
  end if;

  select s.revision, s.updated_at into current_save
  from public.dodex_cloud_saves s
  where s.sync_key = p_key
  for update;

  if not found and p_legacy_key is not null then
    select s.revision, s.updated_at into current_save
    from public.dodex_cloud_saves s
    where s.sync_key = p_legacy_key
    for update;
  end if;

  if found and current_save.revision is distinct from p_expected then
    return jsonb_build_object('ok', false, 'updated_at', current_save.updated_at, 'revision', current_save.revision);
  end if;

  insert into public.dodex_cloud_saves as s (sync_key, updated_at, data, revision)
  values (p_key, now(), p_data, new_revision)
  on conflict (sync_key) do update
    set updated_at = excluded.updated_at, data = excluded.data, revision = excluded.revision
    where s.revision is not distinct from p_expected;

  -- Deux PC ont créé la même sauvegarde au même instant : le second est refusé.
  if not found then
    select s.revision, s.updated_at into current_save
    from public.dodex_cloud_saves s
    where s.sync_key = p_key;
    return jsonb_build_object('ok', false, 'updated_at', current_save.updated_at, 'revision', current_save.revision);
  end if;

  if p_legacy_key ~ '^[0-9a-f]{64}$' then
    delete from public.dodex_cloud_saves s where s.sync_key = p_legacy_key;
  end if;

  return jsonb_build_object('ok', true, 'revision', new_revision);
end;
$$;

revoke all on function public.dodex_load_save(text) from public;
revoke all on function public.dodex_store_save(text, jsonb, uuid, text) from public;
grant execute on function public.dodex_load_save(text) to anon, authenticated;
grant execute on function public.dodex_store_save(text, jsonb, uuid, text) to anon, authenticated;

-- Builds communautaires : publics en lecture et en ajout.
drop policy if exists "Allow public community builds read" on public.dodex_community_builds;
create policy "Allow public community builds read" on public.dodex_community_builds
  for select using (visibility = 'public');

drop policy if exists "Allow public community builds insert" on public.dodex_community_builds;
create policy "Allow public community builds insert" on public.dodex_community_builds
  for insert with check (visibility = 'public');

notify pgrst, 'reload schema';
