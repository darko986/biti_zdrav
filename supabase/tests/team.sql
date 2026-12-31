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
  begin
    update public.team_members set active = false;
    raise exception 'Moderator može mijenjati pristup';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.team_members) <> 2 then raise exception 'Nedostaje tim'; end if;
  begin
    update public.team_members set active = false where role = 'admin';
    raise exception 'Moguće je isključiti admina';
  exception when insufficient_privilege then null; end;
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

-- Profil, privatnost kontakata i zaštita adrese za prijavu.
begin;
insert into auth.users(id,email) values
  ('00000000-0000-0000-0000-000000000001','admin@example.org'),
  ('00000000-0000-0000-0000-000000000002','mod@example.org'),
  ('00000000-0000-0000-0000-000000000003','other@example.org');
insert into public.team_members(user_id,display_name,role)
  select id,'Test',case when email like 'admin%' then 'admin' else 'moderator' end from auth.users;
do $$
begin
  begin
    update auth.users set email_change='new@example.org' where email='mod@example.org';
    raise exception 'Zahtjev za promjenu emaila je prihvaćen';
  exception when insufficient_privilege then null; end;
  begin
    update auth.users set email='new@example.org' where email='admin@example.org';
    raise exception 'Promijenjen email administratora';
  exception when insufficient_privilege then null; end;
  update auth.users set encrypted_password='test', email_change='' where email='mod@example.org';
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  update public.team_members set first_name=' Ana ',last_name='Marić',phone='+387 00 000 000',address='Test 1';
  if not exists (select from public.team_members where display_name='Ana Marić' and address='Test 1')
    then raise exception 'Profil nije ažuriran'; end if;
  begin
    update public.team_members set role='admin';
    raise exception 'Promijenjena uloga';
  exception when insufficient_privilege then null; end;
  begin
    update public.team_members set phone='abc';
    raise exception 'Neispravan broj';
  exception when check_violation then null; end;
  begin
    update public.team_members set last_name=' ';
    raise exception 'Prazno prezime';
  exception when check_violation then null; end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$
begin
  if exists(select from public.team_members where phone is not null or address is not null)
    then raise exception 'Tuđi kontakt je dostupan'; end if;
  update public.team_members set phone=null where display_name='Ana Marić';
  if found then raise exception 'Moderator mijenja tuđi profil'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if not exists(select from public.team_members where phone='+387 00 000 000' and address='Test 1')
    then raise exception 'Administrator ne vidi kontakt'; end if;
  begin
    update public.team_members set address='Drugo' where display_name='Ana Marić';
    raise exception 'Administrator mijenja tuđi profil';
  exception when insufficient_privilege then null; end;
  update public.team_members set first_name='Petar', last_name='Test',phone='',address=' ' where user_id=auth.uid();
  if not exists(select from public.team_members where display_name='Petar Test' and phone is null and address is null)
    then raise exception 'Administrator ne može urediti profil'; end if;
  update public.team_members set active=false where display_name='Ana Marić';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  update public.team_members set phone=null;
  if found then raise exception 'Isključeni član mijenja profil'; end if;
end $$;
rollback;
