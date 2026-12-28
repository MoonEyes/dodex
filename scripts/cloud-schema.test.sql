-- Vérifie docs/SUPABASE_SCHEMA.sql sur un vrai Postgres (lancé par la CI).
-- L'ancien schéma, ouvert à tous, est installé d'abord pour tester aussi la mise à niveau.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create table public.dodex_cloud_saves (
  sync_key text primary key, updated_at timestamptz not null default now(), data jsonb not null
);
alter table public.dodex_cloud_saves enable row level security;
create policy "Allow sync_key read/write" on public.dodex_cloud_saves for all using (true) with check (true);
grant all on public.dodex_cloud_saves to anon, authenticated;
insert into public.dodex_cloud_saves (sync_key, data) values (repeat('a', 64), '{"profiles":[]}');

\ir ../docs/SUPABASE_SCHEMA.sql
\ir ../docs/SUPABASE_SCHEMA.sql

set role anon;
do $$
declare
  k text := 'v3:' || repeat('b', 64);
  legacy text := repeat('a', 64);
  old jsonb; r jsonb; first_rev uuid; op text;
begin
  foreach op in array array[
    'select * from public.dodex_cloud_saves',
    'update public.dodex_cloud_saves set data = ''{}''',
    'delete from public.dodex_cloud_saves',
    'insert into public.dodex_cloud_saves (sync_key, data) values (''x'', ''{}'')'
  ] loop
    begin
      execute op;
      raise exception 'ACCES DIRECT POSSIBLE : %', op;
    exception when insufficient_privilege then null;
    end;
  end loop;

  assert public.dodex_load_save('inconnue') is null, 'clé inconnue';
  old := public.dodex_load_save(legacy);
  assert old -> 'data' ? 'profiles', 'ancienne sauvegarde lisible avec sa clé';

  r := public.dodex_store_save(k, '{"cipher":"1"}', null, legacy);
  assert not (r ->> 'ok')::boolean, 'ancienne sauvegarde écrasée sans accord';
  r := public.dodex_store_save(k, '{"cipher":"1"}', (r ->> 'revision')::uuid, legacy);
  assert (r ->> 'ok')::boolean, 'migration';
  assert public.dodex_load_save(legacy) is null, 'ancienne copie en clair supprimée';
  first_rev := (r ->> 'revision')::uuid;

  r := public.dodex_store_save(k, '{"cipher":"2"}', first_rev);
  assert (r ->> 'ok')::boolean, 'mise à jour';
  r := public.dodex_store_save(k, '{"cipher":"3"}', first_rev);
  assert not (r ->> 'ok')::boolean, 'un PC en retard écrase le Cloud';
  assert public.dodex_load_save(k) -> 'data' ->> 'cipher' = '2', 'données intactes';

  begin
    perform public.dodex_store_save('v3:' || repeat('c', 64), '{"profiles":[]}');
    raise exception 'DONNEES EN CLAIR ACCEPTEES';
  exception when raise_exception then
    if sqlerrm <> 'encrypted data required' then raise; end if;
  end;
end $$;
reset role;
\echo Schéma Cloud OK
