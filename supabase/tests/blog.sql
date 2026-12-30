-- Disposable local PostgreSQL database only. Uses the fixtures from team.sql.
\ir team.sql
alter table auth.users add column raw_app_meta_data jsonb default '{}';
\ir ../migrations/20261230201745_blog.sql

begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into public.bz_team(user_id,display_name,role) values
 ('00000000-0000-0000-0000-000000000001','A','admin');
update auth.users set raw_app_meta_data =
 '{"bz_created_by":"00000000-0000-0000-0000-000000000001","bz_moderator_name":"M"}'
 where id = '00000000-0000-0000-0000-000000000002';
update auth.users set raw_app_meta_data = raw_app_meta_data;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
insert into public.bz_posts(title,category,body,state) values ('M','Tema','Prva verzija','review');
do $$
begin
  if bz_private.is_admin() then raise exception 'Moderator is admin'; end if;
  begin
    perform public.bz_publish(id,updated_at) from public.bz_posts;
    raise exception 'Moderator can publish';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.bz_blog(id,title,category,summary,body,alt,revision)
      select id,title,category,summary,body,alt,updated_at from public.bz_posts;
    raise exception 'Moderator can insert into public blog';
  exception when insufficient_privilege then null; end;
  delete from public.bz_posts;
  if found then raise exception 'Moderator can delete'; end if;
end $$;
set local role anon;
do $$
begin
  if exists(select from public.bz_blog) or has_table_privilege('public.bz_posts','select') then
    raise exception 'Anonymous draft access';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if (select public.bz_publish(id, now()-interval '1 day') from public.bz_posts)
    then raise exception 'Stale revision published'; end if;
  if not (select public.bz_publish(id,updated_at) from public.bz_posts)
    then raise exception 'Publish failed'; end if;
end $$;
insert into public.bz_posts(title,category,body) values ('A','Tema','Privatno');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
update public.bz_posts set body = 'Nacrt',state = 'draft';
do $$
begin
  if (select count(*) from public.bz_posts) <> 1 then raise exception 'Other drafts visible'; end if;
  delete from public.bz_blog;
  if found then raise exception 'Moderator can withdraw'; end if;
end $$;
set local role anon;
do $$
begin
  if (select count(*) from public.bz_blog) <> 1 or
     (select body from public.bz_blog) <> 'Prva verzija' then raise exception 'Wrong snapshot'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
update public.bz_team set active=false where role='moderator';
delete from public.bz_blog;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if exists(select from public.bz_posts) then raise exception 'Disabled account can read'; end if;
  begin
    insert into public.bz_posts(title,category,body) values ('M','Tema','Nacrt');
    raise exception 'Disabled account can write';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
