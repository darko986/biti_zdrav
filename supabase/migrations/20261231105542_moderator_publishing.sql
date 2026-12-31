-- Keep direct writes to public copies and withdrawals restricted to admins.
-- A moderator can publish only an exact, saved revision of their own article.
create function bz_private.publish_blog_post(post_id uuid, expected_version timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor_role text := bz_private.my_team_role();
  article public.blog_drafts;
begin
  if actor_role is null or actor_role not in ('admin', 'moderator') then
    raise insufficient_privilege;
  end if;
  select * into article from public.blog_drafts
    where id = post_id and updated_at = expected_version
      and (actor_role = 'admin' or (author_id = auth.uid() and state = 'review'))
    for update;
  if not found then return false; end if;
  if trim(article.body) = '' then raise exception 'Empty article'; end if;
  insert into public.blog_posts(id,title,category,summary,body,cover,alt,revision)
    values (article.id,article.title,article.category,article.summary,article.body,
            article.cover,article.alt,article.updated_at)
    on conflict (id) do update set
      title=excluded.title, category=excluded.category, summary=excluded.summary,
      body=excluded.body, cover=excluded.cover, alt=excluded.alt, revision=excluded.revision;
  return true;
end;
$$;
revoke all on function bz_private.publish_blog_post(uuid,timestamptz) from public, anon, authenticated;
grant execute on function bz_private.publish_blog_post(uuid,timestamptz) to authenticated;

create or replace function public.publish_blog_post(post_id uuid, expected_version timestamptz)
returns boolean language sql security invoker set search_path = '' as $$
  select bz_private.publish_blog_post($1, $2);
$$;

-- Page sections are shared by editors. Consume the saved revision atomically
-- without granting moderators permission to discard drafts or write arbitrary public data.
create function bz_private.publish_page_content(section_key text, expected_revision uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor_role text := bz_private.my_team_role();
  proposal public.page_drafts;
begin
  if actor_role is null or actor_role not in ('admin', 'moderator') then
    raise insufficient_privilege;
  end if;
  delete from public.page_drafts
    where section = section_key and revision = expected_revision
      and (actor_role = 'admin' or state = 'review')
    returning * into proposal;
  if not found then return false; end if;
  insert into public.page_content(section,changes,revision)
    values (proposal.section, proposal.changes, proposal.revision)
    on conflict (section) do update set changes=excluded.changes,
      revision=excluded.revision, published_at=now();
  return true;
end;
$$;
revoke all on function bz_private.publish_page_content(text,uuid) from public, anon, authenticated;
grant execute on function bz_private.publish_page_content(text,uuid) to authenticated;

create or replace function public.publish_page_content(section_key text, expected_revision uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select bz_private.publish_page_content($1, $2);
$$;

-- 'review' is the existing team-readable state. Published revisions should
-- appear only in the reader's published list, even when paginating.
alter policy post_read on public.blog_drafts using (
  case (select bz_private.my_team_role())
    when 'admin' then true
    when 'moderator' then author_id = (select auth.uid())
    when 'user' then state = 'review' and not exists (
      select 1 from public.blog_posts p
      where p.id = blog_drafts.id and p.revision = blog_drafts.updated_at
    )
    else false
  end
);

notify pgrst, 'reload schema';
