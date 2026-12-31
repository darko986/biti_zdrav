-- Samo za praznu lokalnu testnu bazu.
\ir blog.sql

begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into public.team_members(user_id,display_name,role) values
 ('00000000-0000-0000-0000-000000000001','A','admin'),
 ('00000000-0000-0000-0000-000000000002','M','moderator');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into public.page_drafts(section,changes,state) values ('faq','{"q1":"Test"}','draft');
do $$
declare original uuid;
begin
  select revision into original from public.page_drafts;
  if public.publish_page_content('faq',original) then raise exception 'Moderator published unfinished draft'; end if;
  update public.page_drafts set state='review' where revision=original;
  if not found or exists(select from public.page_drafts where revision=original)
    then raise exception 'Version did not change'; end if;
  if public.publish_page_content('faq',original) then raise exception 'Moderator published a stale draft'; end if;
  begin
    insert into public.page_content(section,changes,revision) values ('faq','{}',original);
    raise exception 'Moderator can overwrite public copy';
  exception when insufficient_privilege then null; end;
  delete from public.page_drafts;
  if found then raise exception 'Moderator can discard'; end if;
end $$;
set local role anon;
do $$
begin
  if has_table_privilege('public.page_drafts','select') or exists(select from public.page_content)
    then raise exception 'Draft exposed'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$
begin
  if exists(select from public.page_drafts) then raise exception 'Non-member access'; end if;
  begin
    perform public.publish_page_content('faq',gen_random_uuid());
    raise exception 'Non-member can publish';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
begin
  if public.publish_page_content('faq',gen_random_uuid()) then raise exception 'Stale publish'; end if;
  if not public.publish_page_content('faq',(select revision from public.page_drafts))
    then raise exception 'Admin cannot publish'; end if;
  if exists(select from public.page_drafts) then raise exception 'Draft not cleared'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
begin
  begin
    insert into public.page_drafts(section,changes,state) values ('faq','{}','draft');
    raise exception 'Stale draft accepted';
  exception when serialization_failure then null; end;
end $$;
insert into public.page_drafts(section,changes,base_revision,state)
  select section,'{}',revision,'review' from public.page_content;
set local role anon;
do $$
begin
  if (select changes->>'q1' from public.page_content) is distinct from 'Test'
    then raise exception 'Draft replaced public copy'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
declare ready uuid;
begin
  select revision into ready from public.page_drafts where section='faq';
  if not public.publish_page_content('faq',ready) then raise exception 'Moderator cannot publish saved section'; end if;
  if exists(select from public.page_drafts) or public.publish_page_content('faq',ready)
    then raise exception 'Section revision was not consumed exactly once'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
update public.team_members set active=false where role='moderator';
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select changes from public.page_content) is distinct from '{}'::jsonb then raise exception 'Restore failed'; end if;
  begin
    perform public.publish_page_content('faq',gen_random_uuid());
    raise exception 'Disabled moderator can publish';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.page_drafts(section,changes,state) values ('home','{}','draft');
    raise exception 'Disabled member can edit';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
