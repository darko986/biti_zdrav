-- Existing members retain their display name until they complete the profile.
-- team_read already limits SELECT to the active member and active admins.
alter table public.team_members
  add column first_name text,
  add column last_name text,
  add column phone text,
  add column address text,
  add constraint team_profile_name check (
    (first_name is null and last_name is null) or
    (first_name is not null and last_name is not null
      and first_name ~ '[^[:space:]]' and last_name ~ '[^[:space:]]'
      and (first_name || last_name) !~ '[[:cntrl:]]'
      and display_name = first_name || ' ' || last_name)
  ),
  add constraint team_profile_phone check (
    phone ~ '^[+]?[0-9(). /-]{6,31}$'
    and length(regexp_replace(phone, '[^0-9]', '', 'g')) between 6 and 15
  ),
  add constraint team_profile_address check (
    length(address) between 1 and 200 and address !~ '[[:cntrl:]]'
  );

grant update (first_name, last_name, phone, address) on public.team_members to authenticated;
create policy edit_own_profile on public.team_members for update to authenticated
  using (active and user_id = (select auth.uid()))
  with check (active and user_id = (select auth.uid()));

-- The separate moderator_access policy allows admins to update active on
-- another row. Row policies combine with OR, so also guard the profile columns.
create function bz_private.prepare_member_profile() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is distinct from old.user_id or not old.active then
    raise insufficient_privilege;
  end if;
  new.first_name := btrim(new.first_name);
  new.last_name := btrim(new.last_name);
  new.display_name := new.first_name || ' ' || new.last_name;
  new.phone := nullif(btrim(new.phone), '');
  new.address := nullif(btrim(new.address), '');
  return new;
end;
$$;
revoke all on function bz_private.prepare_member_profile() from public, anon, authenticated;
create trigger prepare_member_profile
  before update of first_name, last_name, phone, address on public.team_members
  for each row execute function bz_private.prepare_member_profile();

-- Auth writes as its own database role. Check membership without granting
-- that role access to team contact data. Keep password changes and deletion.
create function bz_private.protect_member_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.team_members where user_id = old.id) then
    raise exception 'Team login email cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function bz_private.protect_member_email() from public, anon, authenticated;
create trigger protect_member_email
  before update of email, email_change on auth.users
  for each row when (new.deleted_at is null and (
    new.email is distinct from old.email or
    (new.email_change is distinct from old.email_change and coalesce(new.email_change, '') <> '')
  )) execute function bz_private.protect_member_email();

notify pgrst, 'reload schema';
