-- Samo za praznu lokalnu testnu bazu, bez Supabase projekta i stvarnih naloga.
-- Primijeniti iz korijena repozitorijuma sa psql -X -v ON_ERROR_STOP=1 -f supabase/tests/team.sql
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('request.jwt.claim.sub', true)::uuid
$$;
grant usage on schema auth to authenticated;

\ir ../migrations/20261230144938_bz_team.sql

begin;
insert into auth.users (id) values
('00000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000002'),
('00000000-0000-0000-0000-000000000003');
insert into public.bz_team (user_id,display_name,role) values
('00000000-0000-0000-0000-000000000001','A','admin'),
('00000000-0000-0000-0000-000000000002','M','moderator');

set local role anon;
do $$
begin
  if has_table_privilege('public.bz_team','select') or
     has_any_column_privilege('public.bz_team','update') then
    raise exception 'Anonimni pristup timu';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$
begin
  if exists (select from public.bz_team) or
     has_table_privilege('public.bz_team','insert,delete') or
     has_column_privilege('public.bz_team','role','update') then
    raise exception 'Neovlašten pristup';
  end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from public.bz_team) <> 1 or
    not exists (select from public.bz_team where user_id = auth.uid()) then
    raise exception 'Moderator ne vidi samo svoj profil';
  end if;
  update public.bz_team set active = false;
  if found then raise exception 'Moderator može mijenjati pristup'; end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.bz_team) <> 2 then raise exception 'Nedostaje tim'; end if;
  update public.bz_team set active = false where role = 'admin';
  if found then raise exception 'Moguće je isključiti admina'; end if;
  update public.bz_team set active = false where role = 'moderator';
  if not found then raise exception 'Isključivanje nije uspjelo'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if exists (select from public.bz_team) then raise exception 'Isključeni nalog ima pristup'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  update public.bz_team set active = true where role = 'moderator';
  if not found then raise exception 'Vraćanje pristupa nije uspjelo'; end if;
end $$;
rollback;
