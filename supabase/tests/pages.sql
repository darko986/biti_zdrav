-- Disposable local database only.
\ir blog.sql
\ir ../migrations/20261230205427_page_content.sql
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into public.bz_team(user_id,display_name,role) values
 ('00000000-0000-0000-0000-000000000001','A','admin'),
 ('00000000-0000-0000-0000-000000000002','M','moderator');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into public.bz_page_drafts(section,changes,state) values ('faq','{"q1":"Test"}','draft');
do $$
declare original uuid;
begin
  select revision into original from public.bz_page_drafts;
  update public.bz_page_drafts set state='review' where revision=original;
  if not found or exists(select from public.bz_page_drafts where revision=original)
    then raise exception 'Version did not change'; end if;
  begin
    perform public.bz_publish_page(section,revision) from public.bz_page_drafts;
    raise exception 'Moderator can publish';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.bz_page_content(section,changes,revision) values ('faq','{}',original);
    raise exception 'Moderator can overwrite public copy';
  exception when insufficient_privilege then null; end;
  delete from public.bz_page_drafts;
  if found then raise exception 'Moderator can discard'; end if;
end $$;
set local role anon;
do $$
begin
  if has_table_privilege('public.bz_page_drafts','select') or exists(select from public.bz_page_content)
    then raise exception 'Draft exposed'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$
begin
  if exists(select from public.bz_page_drafts) then raise exception 'Non-member access'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
begin
  if public.bz_publish_page('faq',gen_random_uuid()) then raise exception 'Stale publish'; end if;
  if not public.bz_publish_page('faq',(select revision from public.bz_page_drafts))
    then raise exception 'Admin cannot publish'; end if;
  if exists(select from public.bz_page_drafts) then raise exception 'Draft not cleared'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
begin
  begin
    insert into public.bz_page_drafts(section,changes,state) values ('faq','{}','draft');
    raise exception 'Stale draft accepted';
  exception when serialization_failure then null; end;
end $$;
insert into public.bz_page_drafts(section,changes,base_revision,state)
  select section,'{}',revision,'review' from public.bz_page_content;
set local role anon;
do $$
begin
  if (select changes->>'q1' from public.bz_page_content) is distinct from 'Test'
    then raise exception 'Draft replaced public copy'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.bz_publish_page('faq',(select revision from public.bz_page_drafts));
update public.bz_team set active=false where role='moderator';
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select changes from public.bz_page_content) is distinct from '{}'::jsonb then raise exception 'Restore failed'; end if;
  begin
    insert into public.bz_page_drafts(section,changes,state) values ('home','{}','draft');
    raise exception 'Disabled member can edit';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
