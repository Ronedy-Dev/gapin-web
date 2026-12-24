-- Adresse exacte et position de la boutique : chiffrées par le serveur, jamais publiques.
-- La base ne voit que des octets ; le vendeur lit les siennes, l'équipe de vérification les consulte avec trace.

create function private.set_shop_location(p_user uuid, p_address bytea, p_location bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  if not private.is_active(p_user) then perform private.fail('not_allowed'); end if;
  select x.id, x.country_code into s from private.seller_private sp join public.sellers x on x.id = sp.seller_id
    where sp.user_id = p_user and x.deleted_at is null and x.status not in ('suspended','banned');
  if not found then perform private.fail('not_allowed'); end if;
  update private.seller_private set address_enc = p_address, location_enc = p_location where seller_id = s.id;
  insert into private.audit_logs (actor_id, action, entity_type, entity_id, country_code)
    values (p_user, 'seller.location_change', 'seller', s.id, s.country_code);
  return s.id;
end $$;

create function private.my_shop_location() returns table (address_enc bytea, location_enc bytea)
language sql stable security definer set search_path = '' as $$
  select sp.address_enc, sp.location_enc from private.seller_private sp where sp.seller_id = private.my_seller_id() $$;

create function private.open_shop_location(p_seller uuid) returns table (address_enc bytea, location_enc bytea)
language plpgsql security definer set search_path = '' as $$
declare cc char(2) := (select country_code from public.sellers where id = p_seller);
begin
  perform private.require_permission('validate', cc);
  perform private.log_action('location.view', 'seller', p_seller, cc);
  return query select sp.address_enc, sp.location_enc from private.seller_private sp where sp.seller_id = p_seller;
end $$;

revoke all on function private.set_shop_location(uuid, bytea, bytea), private.my_shop_location(),
  private.open_shop_location(uuid) from public, anon, authenticated;
grant execute on function private.set_shop_location(uuid, bytea, bytea) to service_role;
grant execute on function private.my_shop_location(), private.open_shop_location(uuid) to authenticated;
create function public.set_shop_location(p_user uuid, p_address bytea, p_location bytea) returns uuid
language sql set search_path = '' as $$ select private.set_shop_location(p_user, p_address, p_location) $$;
create function public.my_shop_location() returns table (address_enc bytea, location_enc bytea)
language sql set search_path = '' as $$ select * from private.my_shop_location() $$;
create function public.open_shop_location(p_seller uuid) returns table (address_enc bytea, location_enc bytea)
language sql set search_path = '' as $$ select * from private.open_shop_location(p_seller) $$;
revoke all on function public.set_shop_location(uuid, bytea, bytea), public.my_shop_location(), public.open_shop_location(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.set_shop_location(uuid, bytea, bytea) to service_role;
grant execute on function public.my_shop_location(), public.open_shop_location(uuid) to authenticated;
