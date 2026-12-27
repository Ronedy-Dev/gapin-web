-- Gapin : droits sur les membres de l'équipe, abonnements répétés, taille des listes d'un produit.

-- On ne modifie pas un membre dont le rôle actuel dépasse le sien (et pas seulement le rôle qu'on lui donne)
create or replace function private.check_grant(p_target uuid, p_role uuid, p_countries text[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_permission('team') then perform private.fail('not_allowed'); end if;
  if p_target = private.staff_id() then perform private.fail('own_account'); end if;
  if private.is_super() then return; end if;
  if exists (select 1 from private.staff s join private.roles r on r.id = s.role_id where s.user_id = p_target and r.is_locked)
     or exists (select 1 from private.roles where id = p_role and is_locked)
     or exists (select 1 from private.role_permissions where role_id = p_role and not private.has_permission(permission))
     or exists (select 1 from private.staff s join private.role_permissions rp on rp.role_id = s.role_id
                where s.user_id = p_target and not private.has_permission(rp.permission))
     or exists (select 1 from unnest(p_countries) c where c not in (select private.my_countries('team')))
     or exists (select 1 from private.staff_countries where user_id = p_target
                and country_code not in (select private.my_countries('team')))
     -- Un membre sans pays n'est rattaché à personne : seul le super admin s'en occupe
     or (p_target is not null and exists (select 1 from private.staff where user_id = p_target)
         and not exists (select 1 from private.staff_countries where user_id = p_target))
  then perform private.fail('not_allowed'); end if;
end $$;

-- Un même client compte et prévient au plus une fois par jour, même s'il se réabonne
create or replace function private.count_followers() returns trigger language plpgsql security definer set search_path = '' as $$
declare s uuid := coalesce(new.seller_id, old.seller_id);
begin
  update public.sellers set followers_count = (select count(*) from public.follows where seller_id = s) where id = s;
  if tg_op = 'INSERT' and private.hit('follow:' || new.user_id || ':' || s, 1, interval '1 day') then
    insert into public.seller_stats_daily as d (seller_id, day, new_followers) values (s, current_date, 1)
      on conflict (seller_id, day) do update set new_followers = d.new_followers + 1;
    perform private.notify((select user_id from private.seller_private where seller_id = s),
      'follower', 'Un nouveau client suit votre boutique', null, null);
  end if;
  return null;
end $$;

-- Tailles et couleurs : l'écran limite chaque valeur, la base borne désormais l'ensemble
alter table public.products add constraint products_lists_size
  check (octet_length(array_to_string(sizes, '')) <= 3600 and octet_length(array_to_string(colors, '')) <= 3600) not valid;
