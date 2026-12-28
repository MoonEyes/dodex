-- Vérifie docs/SUPABASE_COMPTES.sql sur un vrai Postgres (lancé par la CI, dans sa propre base).
\set ON_ERROR_STOP on
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
-- Imite la partie de Supabase Auth utilisée par le schéma.
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

\ir ../docs/SUPABASE_COMPTES.sql
\ir ../docs/SUPABASE_COMPTES.sql

set role anon;
do $$
declare op text;
begin
  foreach op in array array[
    'select * from public.dodex_account_saves',
    'select public.dodex_account_load()',
    'select public.dodex_account_store(''{}'')',
    'select public.dodex_account_delete()'
  ] loop
    begin
      execute op;
      raise exception 'ACCES SANS CONNEXION : %', op;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;

set role authenticated;
do $$
declare
  alice text := '00000000-0000-0000-0000-00000000000a';
  bob text := '00000000-0000-0000-0000-00000000000b';
  r jsonb; first_rev uuid; n int;
begin
  perform set_config('request.jwt.claim.sub', alice, true);
  assert public.dodex_account_load() is null, 'compte vide';
  r := public.dodex_account_store('{"v":1}');
  assert (r ->> 'ok')::boolean, 'premier envoi';
  first_rev := (r ->> 'revision')::uuid;
  assert public.dodex_account_load() -> 'data' ->> 'v' = '1', 'lecture';
  assert public.dodex_account_load(first_rev) -> 'data' = 'null'::jsonb, 'pas de données déjà connues';
  assert not (public.dodex_account_store('{"v":2}') ->> 'ok')::boolean, 'écrasement sans connaître la version';
  assert (public.dodex_account_store('{"v":2}', first_rev) ->> 'ok')::boolean, 'mise à jour';
  assert not (public.dodex_account_store('{"v":3}', first_rev) ->> 'ok')::boolean, 'PC en retard';

  perform set_config('request.jwt.claim.sub', bob, true);
  assert public.dodex_account_load() is null, 'Bob lit la sauvegarde d’Alice';
  select count(*) into n from public.dodex_account_saves;
  assert n = 0, 'Bob voit la ligne d’Alice';
  update public.dodex_account_saves set data = '{"v":666}';
  get diagnostics n = row_count;
  assert n = 0, 'Bob modifie la ligne d’Alice';
  begin
    insert into public.dodex_account_saves (user_id, data) values (alice::uuid, '{}');
    raise exception 'BOB ECRIT POUR ALICE';
  exception when insufficient_privilege or unique_violation then null;
  end;
  begin
    perform public.dodex_account_store(jsonb_build_object('x', repeat('a', 3000001)));
    raise exception 'SAUVEGARDE GEANTE ACCEPTEE';
  exception when check_violation then null;
  end;
  perform public.dodex_account_delete();

  perform set_config('request.jwt.claim.sub', alice, true);
  assert public.dodex_account_load() -> 'data' ->> 'v' = '2', 'Alice intacte après le départ de Bob';
  perform public.dodex_account_delete();
end $$;
reset role;
do $$ begin
  assert (select count(*) from auth.users) = 0, 'comptes supprimés';
  assert (select count(*) from public.dodex_account_saves) = 0, 'sauvegardes supprimées avec le compte';
end $$;
\echo Schéma des comptes OK
