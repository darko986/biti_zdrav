-- The IntelliJ staging rename has already run. Fresh databases still have
-- the original names. Never replace tables or copy their data.
alter table if exists public.bz_team rename to team_members;
alter table if exists public.bz_posts rename to blog_drafts;
alter table if exists public.bz_blog rename to blog_posts;
alter table if exists public.bz_page_drafts rename to page_drafts;
alter table if exists public.bz_page_content rename to page_content;

-- Existing policies, foreign keys and grants follow the table identities.
-- Rename labels only, keeping constraints and indexes in place.
alter table public.team_members rename constraint bz_team_pkey to team_members_pkey;
alter table public.team_members rename constraint bz_team_user_id_fkey to team_members_user_id_fkey;
alter table public.team_members rename constraint bz_team_display_name_check to team_members_display_name_check;
alter table public.team_members rename constraint bz_team_role_check to team_members_role_check;
alter table public.blog_drafts rename constraint bz_posts_pkey to blog_drafts_pkey;
alter table public.blog_drafts rename constraint bz_posts_author_id_fkey to blog_drafts_author_id_fkey;
alter table public.blog_drafts rename constraint bz_posts_title_check to blog_drafts_title_check;
alter table public.blog_drafts rename constraint bz_posts_category_check to blog_drafts_category_check;
alter table public.blog_drafts rename constraint bz_posts_summary_check to blog_drafts_summary_check;
alter table public.blog_drafts rename constraint bz_posts_body_check to blog_drafts_body_check;
alter table public.blog_drafts rename constraint bz_posts_cover_check to blog_drafts_cover_check;
alter table public.blog_drafts rename constraint bz_posts_alt_check to blog_drafts_alt_check;
alter table public.blog_drafts rename constraint bz_posts_state_check to blog_drafts_state_check;
alter table public.blog_drafts rename constraint bz_posts_check to blog_drafts_check;
alter table public.blog_posts rename constraint bz_blog_pkey to blog_posts_pkey;
alter table public.blog_posts rename constraint bz_blog_id_fkey to blog_posts_id_fkey;
alter table public.page_drafts rename constraint bz_page_drafts_pkey to page_drafts_pkey;
alter table public.page_drafts rename constraint bz_page_drafts_editor_id_fkey to page_drafts_editor_id_fkey;
alter table public.page_drafts rename constraint bz_page_drafts_section_check to page_drafts_section_check;
alter table public.page_drafts rename constraint bz_page_drafts_changes_check to page_drafts_changes_check;
alter table public.page_drafts rename constraint bz_page_drafts_state_check to page_drafts_state_check;
alter table public.page_content rename constraint bz_page_content_pkey to page_content_pkey;
alter table public.page_content rename constraint bz_page_content_changes_check to page_content_changes_check;

alter index public.bz_posts_author rename to blog_drafts_author;
alter index public.bz_posts_recent rename to blog_drafts_recent;
alter index public.bz_blog_recent rename to blog_posts_recent;
alter index public.bz_drafts_editor rename to page_drafts_editor;

alter trigger bz_stamp on public.blog_drafts rename to update_blog_timestamp;
alter trigger bz_page_update on public.page_drafts rename to update_page_revision;
alter trigger bz_page_base on public.page_drafts rename to check_page_revision;

-- Keep routine OIDs, EXECUTE grants and trigger bindings. The registration
-- trigger on Supabase's auth.users still calls bz_private.register_moderator.
alter function bz_private.bump_post() rename to update_blog_timestamp;
alter function bz_private.stamp_page() rename to update_page_revision;
alter function bz_private.check_page_base() rename to check_page_revision;
alter function public.bz_publish(uuid, timestamptz) rename to publish_blog_post;
alter function public.bz_publish_page(text, uuid) rename to publish_page_content;

create or replace function bz_private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.team_members
    where user_id = (select auth.uid()) and active and role = 'admin'
  );
$$;

create or replace function bz_private.register_moderator() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.raw_app_meta_data ? 'bz_moderator_name' then
    return new;
  end if;
  if not exists (select 1 from public.team_members where active and role = 'admin'
      and user_id = (new.raw_app_meta_data->>'bz_created_by')::uuid) then
    raise exception 'Inactive administrator';
  end if;
  insert into public.team_members (user_id, display_name, role)
  values (new.id, trim(new.raw_app_meta_data->>'bz_moderator_name'), 'moderator');
  return new;
end;
$$;

create or replace function public.publish_blog_post(post_id uuid, expected_version timestamptz)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  article public.blog_drafts;
begin
  if not bz_private.is_admin() then raise insufficient_privilege; end if;
  select * into article from public.blog_drafts where id = post_id
    and updated_at = expected_version for update;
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

create or replace function bz_private.check_page_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.base_revision is distinct from
    (select revision from public.page_content where section = new.section) then
    raise exception 'Stale page revision' using errcode = '40001';
  end if;
  return new;
end;
$$;

create or replace function public.publish_page_content(section_key text, expected_revision uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  proposal public.page_drafts;
begin
  if not bz_private.is_admin() then raise insufficient_privilege; end if;
  delete from public.page_drafts
    where section = section_key and revision = expected_revision returning * into proposal;
  if not found then return false; end if;
  insert into public.page_content(section,changes,revision)
    values (proposal.section, proposal.changes, proposal.revision)
    on conflict (section) do update set changes=excluded.changes,
      revision=excluded.revision, published_at=now();
  return true;
end;
$$;

notify pgrst, 'reload schema';
