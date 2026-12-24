-- Comptes d'essai : parcourir tout l'espace vendeur avec un compte e-mail, tant que les codes par
-- téléphone ne sont pas ouverts. La liste est vide par défaut : rien ne change sans une inscription.
insert into private.platform_settings (key, value) values ('test_accounts', '[]') on conflict (key) do nothing;

create function private.is_test_account(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not coalesce(private.setting('code_channels') ?| array['whatsapp','sms'], false)
     and exists (select 1 from auth.users u
       where u.id = uid and u.email_confirmed_at is not null
         and coalesce(private.setting('test_accounts') ? lower(u.email), false)) $$;

-- Lu par le serveur pour le compte connecté seulement
create function private.my_test_account() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_test_account((select auth.uid())) $$;

-- Un vendeur doit avoir un téléphone vérifié, sauf compte d'essai
create or replace function private.create_shop(p_id uuid, p_user uuid, p_name text, p_country char(2), p_market uuid, p_stall text,
  p_whatsapp bytea, p_whatsapp_hmac bytea, p_category uuid, p_onboarded_by uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active(p_user) then raise exception 'profile_required' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_user and phone_confirmed_at is not null)
     and not private.is_test_account(p_user) then
    raise exception 'phone_required' using errcode = '42501'; end if;
  if p_country not in (select private.open_countries()) then perform private.fail('country_closed'); end if;
  if p_market is not null and not exists (select 1 from public.markets m join public.cities c on c.id = m.city_id
       where m.id = p_market and m.active and c.country_code = p_country) then perform private.fail('bad_market'); end if;
  if p_whatsapp_hmac is null or octet_length(p_whatsapp_hmac) <> 32 then perform private.fail('invalid_data'); end if;
  if exists (select 1 from private.blacklist where value_hmac = p_whatsapp_hmac) then perform private.fail('not_allowed'); end if;
  if exists (select 1 from private.seller_private where whatsapp_hmac = p_whatsapp_hmac) then perform private.fail('whatsapp_taken'); end if;
  insert into public.sellers (id, shop_name, slug, country_code, market_id, stall_location, main_category_id)
    values (p_id, p_name, 'b-' || replace(p_id::text, '-', ''), p_country, p_market, p_stall, p_category);
  insert into private.seller_private (seller_id, user_id, whatsapp_enc, whatsapp_hmac, onboarded_by)
    values (p_id, p_user, p_whatsapp, p_whatsapp_hmac, p_onboarded_by);
  return p_id;
end $$;

-- Aucune boutique n'entre en vérification ni ne devient visible sans téléphone (sauf compte d'essai)
create function private.require_shop_phone() returns trigger language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select user_id from private.seller_private where seller_id = new.id);
begin
  if uid is not null and not private.is_test_account(uid)
     and not exists (select 1 from auth.users where id = uid and phone_confirmed_at is not null) then
    raise exception 'phone_required' using errcode = '42501'; end if;
  return new;
end $$;
create trigger require_shop_phone before update of status on public.sellers
  for each row when (new.status in ('pending','verified') and old.status is distinct from new.status)
  execute function private.require_shop_phone();

-- Codes ouverts ou compte retiré de la liste : les boutiques sans téléphone repassent en brouillon
create function private.close_test_shops() returns trigger language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  for s in select x.id, x.country_code, sp.user_id from public.sellers x
      join private.seller_private sp on sp.seller_id = x.id join auth.users u on u.id = sp.user_id
     where x.status in ('pending','verified') and x.deleted_at is null and u.phone_confirmed_at is null
       and not private.is_test_account(u.id) for update of x loop
    update private.seller_identities set decision = 'resubmit', purge_after = private.purge_date()
      where seller_id = s.id and coalesce(decision, 'approved') = 'approved';
    update public.sellers set status = 'draft', updated_at = now() where id = s.id;
    update private.seller_private set rejection_reason = 'Numéro de téléphone à vérifier' where seller_id = s.id;
    perform private.log_action('seller.phone_required', 'seller', s.id, s.country_code);
    perform private.notify(s.user_id, 'verification', 'Vérifiez votre numéro de téléphone',
      'Ajoutez votre numéro dans Mon espace, puis renvoyez votre pièce.', null);
  end loop;
  return null;
end $$;
create trigger close_test_shops after update of value on private.platform_settings
  for each row when (new.key in ('code_channels', 'test_accounts')) execute function private.close_test_shops();

-- La fiche du back-office dit si le numéro du compte est vérifié
create or replace function private.seller_card(p_seller uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.sellers;
begin
  select * into s from public.sellers where id = p_seller;
  if s.id is null or s.country_code not in (select private.my_countries('vendors','validate','reports','suspend')) then
    perform private.fail('not_allowed'); end if;
  return to_jsonb(s) || (select jsonb_build_object('verified_at', sp.verified_at, 'rejection_reason', sp.rejection_reason,
      'account_status', (select status from public.profiles where id = sp.user_id),
      'phone_verified', exists (select 1 from auth.users where id = sp.user_id and phone_confirmed_at is not null),
      'identity', (select jsonb_build_object('type', i.id_type, 'expiry', i.id_expiry, 'submitted_at', i.submitted_at, 'decision', i.decision)
        from private.seller_identities i where i.seller_id = s.id order by i.submitted_at desc limit 1),
      'contacts_30d', (select count(*) from public.contacts where seller_id = s.id and created_at > now() - interval '30 days'),
      'reports_open', (select count(*) from public.reports where status <> 'closed' and target_id = s.id),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('action', m.action, 'reason', m.reason, 'at', m.created_at,
          'by', (select full_name from private.staff where user_id = m.actor_id)) order by m.created_at desc), '[]')
        from private.moderation_actions m where m.target_type = 'seller' and m.target_id = s.id))
    from private.seller_private sp where sp.seller_id = s.id);
end $$;

revoke all on function private.is_test_account(uuid), private.my_test_account(), private.require_shop_phone(),
  private.close_test_shops() from public, anon, authenticated;
grant execute on function private.my_test_account() to authenticated;
create function public.my_test_account() returns boolean
language sql stable set search_path = '' as $$ select private.my_test_account() $$;
revoke all on function public.my_test_account() from public, anon, authenticated, service_role;
grant execute on function public.my_test_account() to authenticated;
