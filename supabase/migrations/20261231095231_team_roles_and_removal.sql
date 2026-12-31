alter table public.team_members
  drop constraint team_members_role_check,
  add constraint team_members_role_check check (role in ('admin','moderator','user'));

-- Keep the existing Auth trigger and its app_metadata key for older accounts.
-- No role from raw_user_meta_data or the public client is trusted.
alter function bz_private.register_moderator() rename to register_team_member;
create or replace function bz_private.register_team_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  new_role text := coalesce(new.raw_app_meta_data->>'bz_team_role', 'moderator');
begin
  if tg_op = 'UPDATE' and old.raw_app_meta_data ? 'bz_moderator_name' then
    return new;
  end if;
  if new_role not in ('moderator','user') or not exists (
    select 1 from public.team_members where active and role = 'admin'
      and user_id = (new.raw_app_meta_data->>'bz_created_by')::uuid
  ) then
    raise insufficient_privilege;
  end if;
  insert into public.team_members (user_id, display_name, role)
  values (new.id, trim(new.raw_app_meta_data->>'bz_moderator_name'), new_role);
  return new;
end;
$$;

-- prepare_member_profile still guards writes to another member's contact fields.
drop policy moderator_access on public.team_members;
drop policy edit_own_profile on public.team_members;
create policy update_member on public.team_members for update to authenticated
  using ((active and user_id = (select auth.uid())) or
         (role in ('moderator','user') and (select bz_private.is_admin())))
  with check ((active and user_id = (select auth.uid())) or
              (role in ('moderator','user') and (select bz_private.is_admin())));

-- Re-read membership on each statement, including for previously issued tokens.
create function bz_private.my_team_role() returns text
language sql stable security invoker set search_path = '' as $$
  select role from public.team_members where user_id = (select auth.uid()) and active;
$$;
revoke all on function bz_private.my_team_role() from public, anon;
grant execute on function bz_private.my_team_role() to authenticated;

alter policy post_read on public.blog_drafts using (
  case (select bz_private.my_team_role())
    when 'admin' then true
    when 'moderator' then author_id = (select auth.uid())
    when 'user' then state = 'review'
    else false
  end
);
alter policy post_write on public.blog_drafts with check (
  author_id = (select auth.uid()) and (select bz_private.my_team_role()) in ('admin','moderator')
);
alter policy post_edit on public.blog_drafts
  using ((select bz_private.is_admin()) or
    (author_id = (select auth.uid()) and (select bz_private.my_team_role()) = 'moderator'))
  with check ((select bz_private.is_admin()) or
    (author_id = (select auth.uid()) and (select bz_private.my_team_role()) = 'moderator'));

alter policy edit_pages on public.page_drafts
  using ((select bz_private.my_team_role()) in ('admin','moderator'));
alter policy start_page on public.page_drafts
  with check ((select bz_private.my_team_role()) in ('admin','moderator'));
alter policy revise_page on public.page_drafts
  using ((select bz_private.my_team_role()) in ('admin','moderator'))
  with check ((select bz_private.my_team_role()) in ('admin','moderator'));

-- Auth deletion cascades to the profile. Detaching an author must not change
-- timestamps, revisions or publication status, even when a JWT is present.
drop trigger update_blog_timestamp on public.blog_drafts;
create trigger update_blog_timestamp
  before update of title, category, summary, body, cover, alt, state on public.blog_drafts
  for each row execute function bz_private.update_blog_timestamp();
drop trigger update_page_revision on public.page_drafts;
create trigger update_page_revision
  before update of changes, state, base_revision on public.page_drafts
  for each row execute function bz_private.update_page_revision();

alter table public.blog_drafts
  alter column author_id drop not null,
  drop constraint blog_drafts_author_id_fkey,
  add constraint blog_drafts_author_id_fkey foreign key (author_id)
    references public.team_members(user_id) on delete set null;
alter table public.page_drafts
  alter column editor_id drop not null,
  drop constraint page_drafts_editor_id_fkey,
  add constraint page_drafts_editor_id_fkey foreign key (editor_id)
    references public.team_members(user_id) on delete set null;

notify pgrst, 'reload schema';
