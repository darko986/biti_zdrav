-- Auth Admin API sets app_metadata. User-editable metadata never grants membership.
create function bz_private.register_moderator() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.raw_app_meta_data ? 'bz_moderator_name' then
    return new;
  end if;
  if not exists (select 1 from public.bz_team where active and role = 'admin'
      and user_id = (new.raw_app_meta_data->>'bz_created_by')::uuid) then
    raise exception 'Inactive administrator';
  end if;
  insert into public.bz_team (user_id, display_name, role)
  values (new.id, trim(new.raw_app_meta_data->>'bz_moderator_name'), 'moderator');
  return new;
end;
$$;
revoke all on function bz_private.register_moderator() from public, anon, authenticated;
create trigger bz_new_moderator after insert or update of raw_app_meta_data on auth.users
  for each row when (new.raw_app_meta_data ? 'bz_moderator_name')
  execute function bz_private.register_moderator();

-- Private working copies. Even a published article can have unpublished edits.
create table public.bz_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.bz_team(user_id),
  title text not null check (length(trim(title)) between 1 and 160),
  category text not null check (length(trim(category)) between 1 and 60),
  summary text not null default '' check (length(summary) <= 360),
  body text not null check (length(body) <= 100000),
  cover text check (length(cover) <= 480000 and cover like 'data:image/jpeg;base64,%'),
  alt text not null default '' check (length(alt) <= 160),
  state text not null default 'draft' check (state in ('draft','review')),
  updated_at timestamptz not null default clock_timestamp(),
  check (cover is null or trim(alt) <> '')
);
create index bz_posts_author on public.bz_posts(author_id);
create index bz_posts_recent on public.bz_posts(updated_at desc);
create function bz_private.bump_post() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger bz_stamp before update on public.bz_posts
  for each row execute function bz_private.bump_post();

alter table public.bz_posts enable row level security;
revoke all on public.bz_posts from public, anon, authenticated;
grant select, delete on public.bz_posts to authenticated;
grant insert (title, category, summary, body, cover, alt, state),
      update (title, category, summary, body, cover, alt, state)
  on public.bz_posts to authenticated;

create policy post_read on public.bz_posts for select to authenticated using (
  (select bz_private.is_admin()) or (author_id = (select auth.uid()) and
    exists (select from public.bz_team where active and user_id = (select auth.uid())))
);
create policy post_write on public.bz_posts for insert to authenticated with check (
  author_id = (select auth.uid()) and
  exists (select from public.bz_team where active and user_id = (select auth.uid()))
);
create policy post_edit on public.bz_posts for update to authenticated using (
  (select bz_private.is_admin()) or (author_id = (select auth.uid()) and
    exists (select from public.bz_team where active and user_id = (select auth.uid())))
) with check (
  (select bz_private.is_admin()) or (author_id = (select auth.uid()) and
    exists (select from public.bz_team where active and user_id = (select auth.uid())))
);
create policy post_remove on public.bz_posts for delete to authenticated
  using ((select bz_private.is_admin()));

-- Staging has a separate, public copy. No user IDs, emails or private notes.
create table public.bz_blog (
  id uuid primary key references public.bz_posts(id) on delete restrict,
  title text not null,
  category text not null,
  summary text not null,
  body text not null,
  cover text,
  alt text not null,
  revision timestamptz not null,
  published_at timestamptz not null default now()
);
create index bz_blog_recent on public.bz_blog(published_at desc);
alter table public.bz_blog enable row level security;
revoke all on public.bz_blog from public, anon, authenticated;
grant select on public.bz_blog to anon, authenticated;
grant insert,update,delete on public.bz_blog to authenticated;
create policy blog_read on public.bz_blog for select to anon, authenticated using (true);
create policy blog_insert on public.bz_blog for insert to authenticated
  with check ((select bz_private.is_admin()));
create policy blog_update on public.bz_blog for update to authenticated
  using ((select bz_private.is_admin())) with check ((select bz_private.is_admin()));
create policy blog_withdraw on public.bz_blog for delete to authenticated
  using ((select bz_private.is_admin()));

-- Only publish the exact revision reviewed by the admin.
create function public.bz_publish(post_id uuid, expected_version timestamptz)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  article public.bz_posts;
begin
  if not bz_private.is_admin() then raise insufficient_privilege; end if;
  select * into article from public.bz_posts where id = post_id
    and updated_at = expected_version for update;
  if not found then return false; end if;
  if trim(article.body) = '' then raise exception 'Empty article'; end if;
  insert into public.bz_blog(id,title,category,summary,body,cover,alt,revision)
  values (article.id,article.title,article.category,article.summary,article.body,
          article.cover,article.alt,article.updated_at)
  on conflict (id) do update set
    title=excluded.title, category=excluded.category, summary=excluded.summary,
    body=excluded.body, cover=excluded.cover, alt=excluded.alt, revision=excluded.revision;
  return true;
end;
$$;
revoke all on function public.bz_publish(uuid,timestamptz) from public,anon;
grant execute on function public.bz_publish(uuid,timestamptz) to authenticated;
