-- One shared working copy per section, separate from the public staging copy.
create table public.bz_page_drafts (
  section text primary key check (section in (
    'home','support','practice','bio','approach','first','faq','booking',
    'individualna-psihoterapija','parovi','porodica','adolescenti',
    'profesionalna-orijentacija','savjetovanje','kompanije','anksioznost','depresija'
  )),
  changes jsonb not null check (jsonb_typeof(changes) = 'object'
    and octet_length(changes::text) <= 96000
    and not jsonb_path_exists(changes, '$.* ? (@.type() != "string")')),
  state text not null check (state in ('draft','review')),
  revision uuid not null default gen_random_uuid(),
  editor_id uuid not null default auth.uid() references public.bz_team(user_id),
  updated_at timestamptz not null default now()
);
create index bz_drafts_editor on public.bz_page_drafts(editor_id);
create function bz_private.stamp_page() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := gen_random_uuid();
  new.editor_id := auth.uid();
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger bz_page_update before update on public.bz_page_drafts
  for each row execute function bz_private.stamp_page();

alter table public.bz_page_drafts enable row level security;
revoke all on public.bz_page_drafts from public, anon, authenticated;
grant select, delete, insert(section,changes,state), update(changes,state)
  on public.bz_page_drafts to authenticated;
create policy edit_pages on public.bz_page_drafts for select to authenticated
  using (exists (select from public.bz_team where user_id = (select auth.uid()) and active));
create policy start_page on public.bz_page_drafts for insert to authenticated
  with check (exists (select from public.bz_team where user_id = (select auth.uid()) and active));
create policy revise_page on public.bz_page_drafts for update to authenticated
  using (exists (select from public.bz_team where user_id = (select auth.uid()) and active))
  with check (exists (select from public.bz_team where user_id = (select auth.uid()) and active));
create policy discard_page on public.bz_page_drafts for delete to authenticated
  using ((select bz_private.is_admin()));

create table public.bz_page_content (
  section text primary key,
  changes jsonb not null check (jsonb_typeof(changes) = 'object' and octet_length(changes::text) <= 96000),
  revision uuid not null,
  published_at timestamptz not null default now()
);
alter table public.bz_page_content enable row level security;
revoke all on public.bz_page_content from public, anon, authenticated;
grant select on public.bz_page_content to anon, authenticated;
grant insert, update on public.bz_page_content to authenticated;
create policy published_pages on public.bz_page_content for select to anon, authenticated using (true);
create policy publish_page on public.bz_page_content for insert to authenticated
  with check ((select bz_private.is_admin()));
create policy replace_page on public.bz_page_content for update to authenticated
  using ((select bz_private.is_admin())) with check ((select bz_private.is_admin()));

-- Check the base version to prevent an editor who opened a page before publication
-- from starting a new draft based on a stale public copy.
create function bz_private.check_page_base() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.base_revision is distinct from
    (select revision from public.bz_page_content where section = new.section) then
    raise exception 'Stale page revision' using errcode = '40001';
  end if;
  return new;
end;
$$;
alter table public.bz_page_drafts add column base_revision uuid;
grant insert(base_revision) on public.bz_page_drafts to authenticated;
create trigger bz_page_base after insert on public.bz_page_drafts
  for each row execute function bz_private.check_page_base();

create function public.bz_publish_page(section_key text, expected_revision uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  proposal public.bz_page_drafts;
begin
  if not bz_private.is_admin() then raise insufficient_privilege; end if;
  delete from public.bz_page_drafts
    where section = section_key and revision = expected_revision returning * into proposal;
  if not found then return false; end if;
  insert into public.bz_page_content(section,changes,revision)
    values (proposal.section, proposal.changes, proposal.revision)
    on conflict (section) do update set changes=excluded.changes,
      revision=excluded.revision, published_at=now();
  return true;
end;
$$;
revoke all on function public.bz_publish_page(text,uuid) from public,anon;
grant execute on function public.bz_publish_page(text,uuid) to authenticated;
