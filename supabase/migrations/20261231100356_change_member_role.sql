-- Keep UPDATE(role) unavailable to the client, even for its own profile.
create function bz_private.change_member_role(target_user_id uuid, expected_role text, new_role text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not bz_private.is_admin() or target_user_id is null or target_user_id = auth.uid() then
    raise insufficient_privilege;
  end if;
  if expected_role is null or expected_role not in ('user', 'moderator')
     or new_role is null or new_role not in ('user', 'moderator')
     or new_role = expected_role then
    raise invalid_parameter_value;
  end if;

  -- A stale list, a missing account or an administrator cannot match this update.
  update public.team_members set role = new_role
    where user_id = target_user_id and role = expected_role;
  return found;
end;
$$;
revoke all on function bz_private.change_member_role(uuid,text,text) from public, anon, authenticated;
grant execute on function bz_private.change_member_role(uuid,text,text) to authenticated;

create function public.change_member_role(target_user_id uuid, expected_role text, new_role text)
returns boolean
language sql security invoker set search_path = '' as $$
  select bz_private.change_member_role($1, $2, $3);
$$;
revoke all on function public.change_member_role(uuid,text,text) from public, anon, authenticated;
grant execute on function public.change_member_role(uuid,text,text) to authenticated;

notify pgrst, 'reload schema';
