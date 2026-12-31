-- Run only in a disposable local database. Includes all earlier tests.
\ir pages.sql
begin;
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001');
insert into public.team_members(user_id,display_name,role)
  values ('00000000-0000-0000-0000-000000000001','Administrator','admin');
insert into auth.users (id, raw_app_meta_data) values
 ('00000000-0000-0000-0000-000000000002',
  '{"bz_created_by":"00000000-0000-0000-0000-000000000001","bz_moderator_name":"M","bz_team_role":"moderator"}'),
 ('00000000-0000-0000-0000-000000000003',
  '{"bz_created_by":"00000000-0000-0000-0000-000000000001","bz_moderator_name":"U","bz_team_role":"user"}');
do $$
begin
  begin
    insert into auth.users (id,raw_app_meta_data) values (gen_random_uuid(),
      '{"bz_created_by":"00000000-0000-0000-0000-000000000001","bz_moderator_name":"Bad","bz_team_role":"admin"}');
    raise exception 'Unexpected admin';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into public.blog_drafts(title,category,body,state)
  values ('Privatno','Test','Privatno','draft'), ('Pregled','Test','Na pregledu','review'),
         ('Objava','Test','Javno','review');
insert into public.page_drafts(section,changes,state) values ('faq','{"1":"Tekst"}','review');
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.publish_blog_post(id,updated_at) from public.blog_drafts where title='Objava';
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$
begin
  if (select count(*) from public.blog_drafts) <> 1 or
     (select title from public.blog_drafts) is distinct from 'Pregled'
    then raise exception 'Published post also appears as ready'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
update public.blog_drafts set body='Novija privatna verzija', state='draft' where title='Objava';

set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$
begin
  if bz_private.my_team_role() is distinct from 'user' or
     (select count(*) from public.team_members) <> 1 or
     (select count(*) from public.blog_drafts) <> 1 or
     (select title from public.blog_drafts) is distinct from 'Pregled' or
     (select body from public.blog_posts) is distinct from 'Javno' or
     exists(select from public.page_drafts)
    then raise exception 'Incorrect reader visibility'; end if;
  update public.team_members set first_name='Una', last_name='Test' where user_id=auth.uid();
  if not found then raise exception 'Reader profile inaccessible'; end if;
  begin
    insert into public.blog_drafts(title,category,body) values ('U','Test','Test');
    raise exception 'Reader can create posts';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.page_drafts(section,changes,state) values ('bio','{}','draft');
    raise exception 'Reader can create page drafts';
  exception when insufficient_privilege then null; end;
  update public.blog_drafts set body='Test';
  if found then raise exception 'Reader can edit posts'; end if;
  update public.blog_posts set body='Test';
  if found then raise exception 'Reader can edit public copies'; end if;
  delete from public.blog_drafts;
  if found then raise exception 'Reader can delete drafts'; end if;
  delete from public.blog_posts;
  if found then raise exception 'Reader can withdraw public posts'; end if;
  begin
    perform public.publish_blog_post(id,updated_at) from public.blog_drafts;
    raise exception 'Reader can publish';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_page_content('faq',gen_random_uuid());
    raise exception 'Reader can publish pages';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
update public.team_members set active=false where role='user';
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$
begin
  if exists(select from public.blog_drafts) or bz_private.my_team_role() is not null
    then raise exception 'Disabled reader still has access'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
-- Role changes must preserve a disabled account, its profile and the work of its author.
do $$
declare
  reader_id uuid := '00000000-0000-0000-0000-000000000003';
  moderator_id uuid := '00000000-0000-0000-0000-000000000002';
begin
  if has_function_privilege('anon','public.change_member_role(uuid,text,text)','EXECUTE')
     or has_function_privilege('anon','bz_private.change_member_role(uuid,text,text)','EXECUTE')
     or has_column_privilege('authenticated','public.team_members','role','UPDATE')
    then raise exception 'Excessive role permissions'; end if;
  begin
    perform public.change_member_role(auth.uid(),'user','moderator');
    raise exception 'Admin can target self';
  exception when insufficient_privilege then null; end;
  begin
    perform public.change_member_role(reader_id,'user','admin');
    raise exception 'Can grant admin';
  exception when invalid_parameter_value then null; end;
  if not public.change_member_role(reader_id,'user','moderator') then
    raise exception 'Cannot promote user'; end if;
  if public.change_member_role(reader_id,'user','moderator') then
    raise exception 'Stale role change accepted'; end if;
  if not exists(select from public.team_members where user_id=reader_id and not active
                and role='moderator' and first_name='Una' and last_name='Test')
    then raise exception 'Promotion changed profile or enabled login'; end if;
  if not public.change_member_role(reader_id,'moderator','user') or
     not public.change_member_role(moderator_id,'moderator','user')
    then raise exception 'Cannot demote moderator'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
begin
  if bz_private.my_team_role() is distinct from 'user' or
     (select count(*) from public.blog_drafts) <> 1 or
     (select title from public.blog_drafts) is distinct from 'Pregled' or
     exists(select from public.page_drafts)
    then raise exception 'Former moderator still has editor access'; end if;
  update public.blog_drafts set body='Forbidden';
  if found then raise exception 'Former moderator can still edit'; end if;
  begin
    perform public.change_member_role(auth.uid(),'user','moderator');
    raise exception 'User can promote self';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.change_member_role('00000000-0000-0000-0000-000000000002','user','moderator');
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
begin
  update public.blog_drafts set body='Edited' where title='Privatno' and author_id=auth.uid();
  if not found or not exists(select from public.page_drafts where editor_id=auth.uid())
    then raise exception 'Original drafts not restored after promotion'; end if;
  begin
    perform public.change_member_role('00000000-0000-0000-0000-000000000003','user','moderator');
    raise exception 'Moderator can promote others';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000004');
insert into public.team_members(user_id,display_name,role,active)
  values ('00000000-0000-0000-0000-000000000004','Disabled administrator','admin',false);
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000004';
do $$
begin
  begin
    perform public.change_member_role('00000000-0000-0000-0000-000000000003','user','moderator');
    raise exception 'Disabled administrator can change roles';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
begin
  if public.change_member_role('00000000-0000-0000-0000-000000000004','moderator','user')
    then raise exception 'Admin account was modified'; end if;
  begin
    perform public.change_member_role('00000000-0000-0000-0000-000000000004','admin','user');
    raise exception 'Can demote another admin';
  exception when invalid_parameter_value then null; end;
end $$;
update public.team_members set active=true where role='user';

-- Simulate the Auth Admin deletion with the same FK actions, never on a real account.
reset role;
do $$
declare
  articles jsonb;
  pages jsonb;
begin
  select jsonb_agg(to_jsonb(d)-'author_id' order by id) into articles from public.blog_drafts d;
  select jsonb_agg(to_jsonb(d)-'editor_id' order by section) into pages from public.page_drafts d;
  delete from auth.users where id='00000000-0000-0000-0000-000000000002';
  if exists(select from public.team_members where role='moderator') or
     exists(select from public.blog_drafts where author_id is not null) or
     exists(select from public.page_drafts where editor_id is not null) or
     (select jsonb_agg(to_jsonb(d)-'author_id' order by id) from public.blog_drafts d) is distinct from articles or
     (select jsonb_agg(to_jsonb(d)-'editor_id' order by section) from public.page_drafts d) is distinct from pages or
     (select body from public.blog_posts) is distinct from 'Javno'
    then raise exception 'Member deletion affected content or revisions'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$
begin
  if exists(select from public.blog_drafts) or exists(select from public.page_drafts) or
     exists(select from public.team_members) then raise exception 'Deleted member still has access'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
begin
  if not (select public.publish_blog_post(id,updated_at) from public.blog_drafts where title='Pregled') or
     not public.publish_page_content('faq',(select revision from public.page_drafts where section='faq'))
    then raise exception 'Cannot publish preserved drafts'; end if;
end $$;
rollback;
