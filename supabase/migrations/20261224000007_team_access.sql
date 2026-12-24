-- Gapin : accès de secours de l'équipe (téléphone perdu, invitation ratée) et décision sur la version examinée.

-- Droit d'agir sur un membre : droit « team », jamais sur soi, jamais sur plus fort que soi (mêmes règles que set_staff)
create function private.check_member(p_user uuid) returns private.staff
language plpgsql stable security definer set search_path = '' as $$
declare m private.staff;
begin
  if not private.has_permission('team') then perform private.fail('not_allowed'); end if;
  select * into m from private.staff where user_id = p_user;
  if not found then perform private.fail('not_found'); end if;
  perform private.check_grant(p_user, m.role_id,
    array(select country_code::text from private.staff_countries where user_id = p_user));
  return m;
end $$;

-- Téléphone ou mot de passe perdu : les appareils et les sessions du membre sont effacés.
-- Le serveur remplace ensuite le mot de passe et fournit un lien à usage unique.
create function private.reset_staff_access(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.staff := private.check_member(p_user);
begin
  if m.status = 'suspended' then perform private.fail('bad_status'); end if;
  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  -- Une invitation pas encore acceptée repart pour 30 minutes
  if m.status = 'invited' then
    update private.staff set invite_expires_at = now() + interval '30 minutes' where user_id = p_user;
  end if;
  perform private.log_action('staff.reset_access', 'staff', p_user,
    (select country_code from private.staff_countries where user_id = p_user order by 1 limit 1));
end $$;

-- Invitation jamais acceptée : le compte disparaît, l'adresse peut être réinvitée
create function private.cancel_invite(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.staff := private.check_member(p_user);
begin
  if m.status <> 'invited' then perform private.fail('bad_status'); end if;
  perform private.log_action('staff.invite_cancel', 'staff', p_user, null, jsonb_build_object('name', m.full_name));
  delete from auth.users where id = p_user;
end $$;

-- Ajout ou retrait d'un appareil par le membre lui-même : laissé au journal
create function private.log_my_device(p_added boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.staff_id();
begin
  if me is null then perform private.fail('not_allowed'); end if;
  perform private.log_action(case when p_added then 'staff.device_add' else 'staff.device_remove' end, 'staff', me, null);
end $$;

-- Décision seulement sur la version examinée : la boutique est verrouillée, puis comparée
create function private.decide_seller_seen(p_seller uuid, p_decision text, p_reason text, p_seen timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare seen timestamptz;
begin
  if private.staff_id() is null then perform private.fail('not_allowed'); end if;
  select updated_at into seen from public.sellers where id = p_seller for update;
  if found and seen is distinct from p_seen then perform private.fail('changed'); end if;
  perform private.decide_seller(p_seller, p_decision, p_reason);
end $$;

create function public.reset_staff_access(p_user uuid) returns void
language sql set search_path = '' as $$ select private.reset_staff_access(p_user) $$;
create function public.cancel_invite(p_user uuid) returns void
language sql set search_path = '' as $$ select private.cancel_invite(p_user) $$;
create function public.log_my_device(p_added boolean) returns void
language sql set search_path = '' as $$ select private.log_my_device(p_added) $$;
create function public.decide_seller_seen(p_seller uuid, p_decision text, p_reason text, p_seen timestamptz) returns void
language sql set search_path = '' as $$ select private.decide_seller_seen(p_seller, p_decision, p_reason, p_seen) $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and p.proname in ('check_member', 'reset_staff_access', 'cancel_invite', 'log_my_device', 'decide_seller_seen') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
  end loop;
end $$;
grant execute on function
  private.reset_staff_access(uuid), private.cancel_invite(uuid), private.log_my_device(boolean),
  private.decide_seller_seen(uuid, text, text, timestamptz),
  public.reset_staff_access(uuid), public.cancel_invite(uuid), public.log_my_device(boolean),
  public.decide_seller_seen(uuid, text, text, timestamptz)
  to authenticated;
