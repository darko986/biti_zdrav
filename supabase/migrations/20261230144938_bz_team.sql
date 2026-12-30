-- Pokrenuti jednom, samo u zasebnom staging projektu.
begin;

create table public.bz_team (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  role text not null check (role in ('admin', 'moderator')),
  active boolean not null default true
);

alter table public.bz_team enable row level security;
revoke all on table public.bz_team from public, anon, authenticated;
grant select on table public.bz_team to authenticated;
grant update (active) on table public.bz_team to authenticated;

-- Funkcija je izvan javnog API-ja da se izbjegne rekurzivna RLS provjera.
create schema if not exists bz_private;
revoke all on schema bz_private from public, anon, authenticated;
grant usage on schema bz_private to authenticated;

create function bz_private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.bz_team
    where user_id = (select auth.uid()) and active and role = 'admin'
  );
$$;
revoke all on function bz_private.is_admin() from public, anon, authenticated;
grant execute on function bz_private.is_admin() to authenticated;

create policy team_read on public.bz_team
  for select to authenticated
  using ((active and user_id = (select auth.uid())) or (select bz_private.is_admin()));

create policy moderator_access on public.bz_team
  for update to authenticated
  using (role = 'moderator' and (select bz_private.is_admin()))
  with check (role = 'moderator' and (select bz_private.is_admin()));

commit;
