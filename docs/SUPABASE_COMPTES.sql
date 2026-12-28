-- Comptes DODEX (connexion Discord) : une sauvegarde par joueur.
-- À coller dans le SQL Editor du projet Supabase officiel de DODEX. Peut être relancé sans perte.
-- Rien à voir avec SUPABASE_SCHEMA.sql, qui sert à la synchro par Code Sync sur un Supabase personnel.

create table if not exists public.dodex_account_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now(),
  revision uuid not null default gen_random_uuid(),
  data jsonb not null,
  constraint dodex_account_saves_size check (octet_length(data::text) <= 3000000)
);

-- Chacun ne voit et ne modifie que sa propre ligne. Sans connexion, aucun accès.
alter table public.dodex_account_saves enable row level security;
revoke all on table public.dodex_account_saves from public, anon, authenticated;
grant select, insert, update on table public.dodex_account_saves to authenticated;

drop policy if exists "Own save: read" on public.dodex_account_saves;
create policy "Own save: read" on public.dodex_account_saves
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Own save: create" on public.dodex_account_saves;
create policy "Own save: create" on public.dodex_account_saves
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Own save: update" on public.dodex_account_saves;
create policy "Own save: update" on public.dodex_account_saves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Les données ne sont renvoyées que si ce PC n'a pas déjà cette version.
create or replace function public.dodex_account_load(p_known uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'revision', s.revision,
    'updated_at', s.updated_at,
    'data', case when s.revision is distinct from p_known then s.data end
  )
  from public.dodex_account_saves s
  where s.user_id = (select auth.uid());
$$;

-- N'écrit que si le compte contient encore la version que ce PC connaît.
create or replace function public.dodex_account_store(p_data jsonb, p_expected uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_revision uuid := gen_random_uuid();
  saved_at timestamptz;
begin
  insert into public.dodex_account_saves as s (user_id, updated_at, revision, data)
  values ((select auth.uid()), now(), new_revision, p_data)
  on conflict (user_id) do update
    set updated_at = excluded.updated_at, revision = excluded.revision, data = excluded.data
    where s.revision is not distinct from p_expected
  returning s.updated_at into saved_at;

  if not found then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'revision', new_revision, 'updated_at', saved_at);
end;
$$;

-- Efface le compte connecté. Sa sauvegarde part avec lui (on delete cascade).
create or replace function public.dodex_account_delete()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke all on function public.dodex_account_load(uuid) from public, anon;
revoke all on function public.dodex_account_store(jsonb, uuid) from public, anon;
revoke all on function public.dodex_account_delete() from public, anon;
grant execute on function public.dodex_account_load(uuid) to authenticated;
grant execute on function public.dodex_account_store(jsonb, uuid) to authenticated;
grant execute on function public.dodex_account_delete() to authenticated;

notify pgrst, 'reload schema';
