-- Samo za praznu lokalnu testnu bazu.
\ir setup.sql

begin;
insert into auth.users (id) values
('00000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000002'),
('00000000-0000-0000-0000-000000000003');
insert into public.team_members (user_id,display_name,role) values
('00000000-0000-0000-0000-000000000001','A','admin'),
('00000000-0000-0000-0000-000000000002','M','moderator');

set local role anon;
do $$
begin
  if has_table_privilege('public.team_members','select') or
     has_any_column_privilege('public.team_members','update') then
    raise exception 'Anonimni pristup timu';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$
begin
  if exists (select from public.team_members) or
     has_table_privilege('public.team_members','insert,delete') or
     has_column_privilege('public.team_members','role','update') then
    raise exception 'Neovlašten pristup';
  end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from public.team_members) <> 1 or
    not exists (select from public.team_members where user_id = auth.uid()) then
    raise exception 'Moderator ne vidi samo svoj profil';
  end if;
  update public.team_members set active = false;
  if found then raise exception 'Moderator može mijenjati pristup'; end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.team_members) <> 2 then raise exception 'Nedostaje tim'; end if;
  update public.team_members set active = false where role = 'admin';
  if found then raise exception 'Moguće je isključiti admina'; end if;
  update public.team_members set active = false where role = 'moderator';
  if not found then raise exception 'Isključivanje nije uspjelo'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if exists (select from public.team_members) then raise exception 'Isključeni nalog ima pristup'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  update public.team_members set active = true where role = 'moderator';
  if not found then raise exception 'Vraćanje pristupa nije uspjelo'; end if;
end $$;
rollback;
