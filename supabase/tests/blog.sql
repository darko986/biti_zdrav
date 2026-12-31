-- Samo za praznu lokalnu testnu bazu.
\ir team.sql

begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into public.team_members(user_id,display_name,role) values
 ('00000000-0000-0000-0000-000000000001','A','admin');
update auth.users set raw_app_meta_data =
 '{"bz_created_by":"00000000-0000-0000-0000-000000000001","bz_moderator_name":"M"}'
 where id = '00000000-0000-0000-0000-000000000002';
update auth.users set raw_app_meta_data = raw_app_meta_data;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
insert into public.blog_drafts(title,category,body,state) values ('M','Tema','Prva verzija','review');
do $$
begin
  if bz_private.is_admin() then raise exception 'Moderator is admin'; end if;
  begin
    perform public.publish_blog_post(id,updated_at) from public.blog_drafts;
    raise exception 'Moderator can publish';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.blog_posts(id,title,category,summary,body,alt,revision)
      select id,title,category,summary,body,alt,updated_at from public.blog_drafts;
    raise exception 'Moderator can insert into public blog';
  exception when insufficient_privilege then null; end;
  delete from public.blog_drafts;
  if found then raise exception 'Moderator can delete'; end if;
end $$;
set local role anon;
do $$
begin
  if exists(select from public.blog_posts) or has_table_privilege('public.blog_drafts','select') then
    raise exception 'Anonymous draft access';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if (select public.publish_blog_post(id, now()-interval '1 day') from public.blog_drafts)
    then raise exception 'Stale revision published'; end if;
  if not (select public.publish_blog_post(id,updated_at) from public.blog_drafts)
    then raise exception 'Publish failed'; end if;
end $$;
insert into public.blog_drafts(title,category,body) values ('A','Tema','Privatno');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
update public.blog_drafts set body = 'Nacrt',state = 'draft';
do $$
begin
  if (select count(*) from public.blog_drafts) <> 1 then raise exception 'Other drafts visible'; end if;
  delete from public.blog_posts;
  if found then raise exception 'Moderator can withdraw'; end if;
end $$;
set local role anon;
do $$
begin
  if (select count(*) from public.blog_posts) <> 1 or
     (select body from public.blog_posts) <> 'Prva verzija' then raise exception 'Wrong snapshot'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
update public.team_members set active=false where role='moderator';
delete from public.blog_posts;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if exists(select from public.blog_drafts) then raise exception 'Disabled account can read'; end if;
  begin
    insert into public.blog_drafts(title,category,body) values ('M','Tema','Nacrt');
    raise exception 'Disabled account can write';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
