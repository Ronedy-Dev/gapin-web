-- Gapin, lot 1 : règles corrigées après l'audit du 24 décembre 2026.

-- 1. Conditions d'utilisation : la date n'est écrite que si la version en vigueur est acceptée
create function private.profiles_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.terms_version is null or new.terms_version is distinct from (private.setting('terms_version') #>> '{}') then
    perform private.fail('terms_required');
  end if;
  new.terms_accepted_at := now();
  return new;
end $$;
create trigger profiles_before_insert before insert on public.profiles
  for each row execute function private.profiles_before_insert();
grant insert (terms_version) on public.profiles to authenticated;
-- Même règle qu'avant ; écrite ainsi, elle n'est calculée qu'une fois par requête
alter policy own_insert on public.profiles
  with check (id = (select auth.uid()) and coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'true');

-- 2. Produits : quota et devise du pays ; un produit retiré par l'équipe ne compte pas
create or replace function private.products_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if tg_op = 'INSERT' or (old.status = 'removed' and new.status <> 'removed') then
    -- Le verrou sur la boutique empêche deux ajouts simultanés de dépasser la limite
    perform 1 from public.sellers where id = new.seller_id for update;
    select k.product_quota, k.currency into c
      from public.sellers s join public.countries k on k.code = s.country_code where s.id = new.seller_id;
    if (select count(*) from public.products where seller_id = new.seller_id and deleted_at is null
          and status <> 'removed' and id <> new.id) >= c.product_quota then
      perform private.fail('quota_products');
    end if;
    new.currency := c.currency;
  end if;
  new.updated_at := now();
  new.search := to_tsvector('french', extensions.unaccent(new.title || ' ' || coalesce(new.description, '')));
  return new;
end $$;

-- 3. Compteurs publics de la boutique
create function private.count_products() returns trigger language plpgsql security definer set search_path = '' as $$
declare s uuid := coalesce(new.seller_id, old.seller_id);
begin
  update public.sellers set products_count = (select count(*) from public.products
    where seller_id = s and deleted_at is null and status in ('active','sold_out')) where id = s;
  return null;
end $$;
create trigger count_products after insert or delete or update of status, deleted_at on public.products
  for each row execute function private.count_products();
create function private.count_followers() returns trigger language plpgsql security definer set search_path = '' as $$
declare s uuid := coalesce(new.seller_id, old.seller_id);
begin
  update public.sellers set followers_count = (select count(*) from public.follows where seller_id = s) where id = s;
  if tg_op = 'INSERT' then
    insert into public.seller_stats_daily as d (seller_id, day, new_followers) values (s, current_date, 1)
      on conflict (seller_id, day) do update set new_followers = d.new_followers + 1;
    perform private.notify((select user_id from private.seller_private where seller_id = s),
      'follower', 'Un nouveau client suit votre boutique', null, null);
  end if;
  return null;
end $$;
create trigger count_followers after insert or delete on public.follows
  for each row execute function private.count_followers();

-- Clés lues à chaque clic, contact ou envoi groupé
create index follows_seller_idx on public.follows (seller_id);
create index favorites_product_idx on public.favorites (product_id);
create index contacts_product_idx on public.contacts (product_id);
create index profiles_country_idx on public.profiles (country_code);
create index markets_city_idx on public.markets (city_id);

-- 4. Contact : pays ouvert, jamais sa propre boutique, clics comptés
create or replace function private.contact_seller(p_seller uuid, p_product uuid)
returns table (whatsapp_enc bytea, product_title text, price int, currency char(3))
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := (select auth.uid()); s record; p record;
begin
  if not private.is_active_user() then perform private.fail('not_allowed'); end if;
  perform pg_advisory_xact_lock(hashtextextended('contact:' || uid::text, 0));
  select sp.whatsapp_enc, sp.user_id into s from private.seller_private sp join public.sellers x on x.id = sp.seller_id
   where x.id = p_seller and x.status = 'verified' and x.deleted_at is null
     and x.country_code in (select private.open_countries());
  if not found then perform private.fail('not_found'); end if;
  if s.user_id = uid then perform private.fail('own_shop'); end if;
  if p_product is not null then
    select x.title, x.price, x.currency into p from public.products x
     where x.id = p_product and x.seller_id = p_seller and x.status = 'active' and x.deleted_at is null;
    if not found then perform private.fail('not_found'); end if;
  end if;
  -- Anti-aspiration des numéros : 20 boutiques différentes et 60 contacts par 24 h
  if (select count(distinct c.seller_id) from public.contacts c
       where c.client_id = uid and c.created_at > now() - interval '24 hours' and c.seller_id <> p_seller) >= 20
     or (select count(*) from public.contacts c where c.client_id = uid and c.created_at > now() - interval '24 hours') >= 60
  then perform private.fail('rate_limited'); end if;
  if not exists (select 1 from public.contacts c where c.client_id = uid and c.seller_id = p_seller
                 and c.product_id is not distinct from p_product and c.created_at > now() - interval '10 minutes') then
    insert into public.contacts (client_id, seller_id, product_id) values (uid, p_seller, p_product);
    insert into public.seller_stats_daily as d (seller_id, day, contact_clicks) values (p_seller, current_date, 1)
      on conflict (seller_id, day) do update set contact_clicks = d.contact_clicks + 1;
    if p_product is not null then
      insert into public.product_stats_daily as d (product_id, day, contacts) values (p_product, current_date, 1)
        on conflict (product_id, day) do update set contacts = d.contacts + 1;
    end if;
  end if;
  if p_product is null then return query select s.whatsapp_enc, null::text, null::int, null::char(3);
  else return query select s.whatsapp_enc, p.title, p.price, p.currency; end if;
end $$;

-- 5. Avis : prénom affiché tant que le compte existe, date de la réponse
create or replace function private.create_review(p_product uuid, p_rating int, p_comment text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); c public.contacts; rid uuid; owner uuid;
begin
  if not private.is_active_user() then perform private.fail('not_allowed'); end if;
  select * into c from public.contacts where client_id = uid and product_id = p_product
    and created_at < now() - interval '24 hours' order by created_at limit 1;
  if c.id is null then perform private.fail('no_eligible_contact'); end if;
  select user_id into owner from private.seller_private where seller_id = c.seller_id;
  if owner = uid then perform private.fail('own_shop'); end if;
  insert into public.reviews (seller_id, product_id, rating, comment, author_name)
    values (c.seller_id, p_product, p_rating, p_comment, (select first_name from public.profiles where id = uid))
    returning id into rid;
  insert into private.review_authors values (rid, uid, c.id, p_product);
  perform private.notify(owner, 'review', 'Nouvel avis sur un de vos produits', null, null);
  return rid;
end $$;
create or replace function private.reply_review(p_review uuid, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if length(btrim(coalesce(p_reply, ''))) < 2 then perform private.fail('invalid_data'); end if;
  update public.reviews set seller_reply = btrim(p_reply), seller_reply_at = now()
   where id = p_review and seller_reply is null and seller_id = private.my_seller_id();
  if not found then perform private.fail('not_allowed'); end if;
end $$;
-- Compte supprimé : l'avis reste, sans prénom
create function private.anonymise_review() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.reviews set author_name = null where id = new.review_id; return null; end $$;
create trigger anonymise_review after update of client_id on private.review_authors
  for each row when (new.client_id is null) execute function private.anonymise_review();

-- 6. Signalement : rattaché au pays de la cible
create or replace function private.create_report(p_type text, p_target uuid, p_reason smallint, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); cc char(2);
begin
  if not private.is_active_user() then perform private.fail('not_allowed'); end if;
  perform pg_advisory_xact_lock(hashtextextended('report:' || uid::text, 0));
  if (select count(*) from public.reports where reporter_id = uid and created_at > now() - interval '24 hours') >= 10
  then perform private.fail('rate_limited'); end if;
  cc := private.target_country(p_type, p_target);
  if cc is null then perform private.fail('not_found'); end if;
  insert into public.reports (reporter_id, target_type, target_id, reason_id, comment, country_code)
    values (uid, p_type, p_target, p_reason, p_comment, cc);
end $$;
create function private.target_country(p_type text, p_target uuid) returns char(2)
language sql stable security definer set search_path = '' as $$
  select s.country_code from public.sellers s where s.id = case p_type
    when 'seller'  then p_target
    when 'product' then (select seller_id from public.products where id = p_target)
    when 'review'  then (select seller_id from public.reviews where id = p_target) end $$;

-- 7. Boutique : réservée au serveur, qui vérifie le numéro, le chiffre et calcule son empreinte.
--    Avant, un utilisateur pouvait appeler ces fonctions directement avec un faux numéro.
drop function public.create_my_shop(uuid, text, char, uuid, text, bytea, uuid);
drop function private.create_my_shop(uuid, text, char, uuid, text, bytea, uuid);
drop function private.create_shop(uuid, uuid, text, char, uuid, text, bytea, uuid, uuid);
drop function public.change_shop_identity(text, uuid, bytea);
drop function private.change_shop_identity(text, uuid, bytea);

create function private.create_shop(p_id uuid, p_user uuid, p_name text, p_country char(2), p_market uuid, p_stall text,
  p_whatsapp bytea, p_whatsapp_hmac bytea, p_category uuid, p_onboarded_by uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active(p_user) then raise exception 'profile_required' using errcode = '42501'; end if;
  -- Un vendeur doit avoir un TÉLÉPHONE vérifié : l'e-mail ne suffit pas
  if not exists (select 1 from auth.users where id = p_user and phone_confirmed_at is not null) then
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

-- Nom, marché ou WhatsApp : tout changement retire la boutique jusqu'à revérification
create function private.change_shop_identity(p_user uuid, p_name text, p_market uuid, p_whatsapp bytea, p_whatsapp_hmac bytea)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  if not private.is_active(p_user) then perform private.fail('not_allowed'); end if;
  select x.id, x.status, x.country_code into s from private.seller_private sp join public.sellers x on x.id = sp.seller_id
    where sp.user_id = p_user and x.deleted_at is null and x.status not in ('suspended','banned') for update of x;
  if not found then perform private.fail('not_allowed'); end if;
  if p_market is not null and not exists (select 1 from public.markets m join public.cities c on c.id = m.city_id
       where m.id = p_market and m.active and c.country_code = s.country_code) then perform private.fail('bad_market'); end if;
  if (p_whatsapp is null) <> (p_whatsapp_hmac is null) or octet_length(p_whatsapp_hmac) <> 32 then perform private.fail('invalid_data'); end if;
  if exists (select 1 from private.blacklist where value_hmac = p_whatsapp_hmac) then perform private.fail('not_allowed'); end if;
  if exists (select 1 from private.seller_private where whatsapp_hmac = p_whatsapp_hmac and seller_id <> s.id) then
    perform private.fail('whatsapp_taken'); end if;
  update public.sellers set shop_name = coalesce(p_name, shop_name), market_id = coalesce(p_market, market_id),
     -- Seule une boutique qui était vérifiée revient dans la file : les autres gardent leur statut
     status = case when status = 'verified' then 'pending' else status end, updated_at = now() where id = s.id;
  update private.seller_private set whatsapp_enc = coalesce(p_whatsapp, whatsapp_enc),
     whatsapp_hmac = coalesce(p_whatsapp_hmac, whatsapp_hmac), verified_at = null where seller_id = s.id;
  insert into private.audit_logs (actor_id, action, entity_type, entity_id, country_code)
    values (p_user, 'seller.identity_change', 'seller', s.id, s.country_code);
  return s.id;
end $$;

-- 8. Pièces : même contrôle qu'avant, plus les types acceptés par le pays et la même pièce renvoyée par la même boutique
create or replace function private.submit_identity(p_user uuid, p_seller uuid, p_type text, p_number_enc bytea,
  p_number_hmac bytea, p_expiry date, p_front text, p_back text, p_selfie text, p_key_version int) returns void
language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  if not private.is_active(p_user) then perform private.fail('not_allowed'); end if;
  select x.status, x.country_code, c.accepted_id_types into s from public.sellers x
    join private.seller_private sp on sp.seller_id = x.id join public.countries c on c.code = x.country_code
   where x.id = p_seller and sp.user_id = p_user and x.deleted_at is null for update of x;
  if not found or s.status not in ('draft','rejected','pending') then perform private.fail('not_allowed'); end if;
  if not p_type = any (s.accepted_id_types) then perform private.fail('id_type_refused'); end if;
  if p_expiry is not null and p_expiry < current_date then perform private.fail('expired_document'); end if;
  if exists (select 1 from private.blacklist where value_hmac = p_number_hmac) then perform private.fail('not_allowed'); end if;
  -- L'ancienne pièce validée de CETTE boutique laisse la place à la nouvelle
  update private.seller_identities set decision = 'resubmit', purge_after = private.purge_date()
    where seller_id = p_seller and decision = 'approved';
  insert into private.seller_identities (seller_id, id_type, id_number_enc, id_number_hmac, id_expiry,
      front_key, back_key, selfie_key, key_version)
    values (p_seller, p_type, p_number_enc, p_number_hmac, p_expiry, p_front, p_back, p_selfie, p_key_version);
  update public.sellers set status = 'pending', updated_at = now() where id = p_seller;
  insert into private.audit_logs (actor_id, action, entity_type, entity_id, country_code)
    values (p_user, 'identity.submit', 'seller', p_seller, s.country_code);
end $$;
create function private.purge_date() returns date language sql stable security definer set search_path = '' as $$
  select current_date + coalesce((private.setting('identity_purge_days') #>> '{}')::int, 30) $$;

-- 9. Ouverture d'une pièce : droit « ids », pays du vendeur, jamais la sienne, journal dans la même transaction
drop function public.open_identity(uuid);
drop function private.open_identity(uuid);
create function private.open_identity(p_seller uuid)
returns table (id_type text, id_number_enc bytea, id_expiry date, front_key text, back_key text, selfie_key text,
  decision text, submitted_at timestamptz, whatsapp_enc bytea)
language plpgsql security definer set search_path = '' as $$
declare cc char(2) := (select country_code from public.sellers where id = p_seller);
begin
  perform private.require_permission('ids', cc);
  if exists (select 1 from private.seller_private where seller_id = p_seller and user_id = (select auth.uid())) then
    perform private.fail('own_shop'); end if;
  perform private.log_action('identity.view', 'seller', p_seller, cc);
  return query select i.id_type, i.id_number_enc, i.id_expiry, i.front_key, i.back_key, i.selfie_key, i.decision,
      i.submitted_at, sp.whatsapp_enc
    from private.seller_identities i join private.seller_private sp on sp.seller_id = i.seller_id
    where i.seller_id = p_seller order by i.submitted_at desc limit 1;
end $$;

-- 10. Décisions sur une boutique
create or replace function private.decide_seller(p_seller uuid, p_decision text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); s record; next_status text; why text := nullif(btrim(p_reason), '');
begin
  select x.id, x.status, x.country_code, sp.user_id, sp.whatsapp_hmac into s
    from public.sellers x join private.seller_private sp on sp.seller_id = x.id
    where x.id = p_seller and x.deleted_at is null for update of x;
  if not found then
    if private.staff_id() is null then perform private.fail('not_allowed'); end if;
    perform private.fail('not_found');
  end if;
  perform private.require_permission(case when p_decision in ('approved','rejected','resubmit') then 'validate'
    when p_decision = 'warned' then 'reports' else 'suspend' end, s.country_code);
  if s.user_id = uid then perform private.fail('own_shop'); end if;
  if p_decision is null or p_decision not in ('approved','rejected','resubmit','warned','suspended','banned','restored') then
    perform private.fail('bad_decision'); end if;
  if p_decision <> 'approved' and coalesce(length(why), 0) < 3 then perform private.fail('reason_required'); end if;
  if not (case p_decision
      when 'approved'  then s.status = 'pending'
      when 'rejected'  then s.status = 'pending'
      when 'resubmit'  then s.status in ('pending','verified')
      when 'suspended' then s.status not in ('suspended','banned')
      when 'banned'    then s.status <> 'banned'
      when 'restored'  then s.status in ('suspended','banned')
      else true end) then perform private.fail('bad_status'); end if;

  if p_decision = 'approved' then
    if not private.is_active(s.user_id) then perform private.fail('account_blocked'); end if;
    if not exists (select 1 from private.seller_identities where seller_id = s.id and coalesce(decision, 'approved') = 'approved'
         and (id_expiry is null or id_expiry >= current_date)) then perform private.fail('identity_required'); end if;
    if exists (select 1 from private.blacklist b where b.value_hmac = s.whatsapp_hmac or b.value_hmac in (
         select id_number_hmac from private.seller_identities where seller_id = s.id
           and coalesce(decision, 'approved') = 'approved')) then perform private.fail('not_allowed'); end if;
    update private.seller_identities set decision = 'approved', reviewed_by = uid, reviewed_at = now(), purge_after = null
      where seller_id = s.id and decision is null;
  elsif p_decision in ('rejected','resubmit','banned') then
    -- Toute pièce en cours OU déjà validée est close et reçoit une date de suppression
    if p_decision = 'banned' then
      insert into private.blacklist (kind, value_hmac, reason, created_by)
        select 'id_number', id_number_hmac, why, uid from private.seller_identities
          where seller_id = s.id and coalesce(decision, 'approved') = 'approved'
        union select 'phone', s.whatsapp_hmac, why, uid where s.whatsapp_hmac is not null
        on conflict (value_hmac) do nothing;
      update public.profiles set status = 'banned' where id = s.user_id;
    end if;
    update private.seller_identities set decision = case p_decision when 'resubmit' then 'resubmit' else 'rejected' end,
        reviewed_by = uid, reviewed_at = now(), purge_after = private.purge_date()
      where seller_id = s.id and coalesce(decision, 'approved') = 'approved';
  elsif p_decision = 'restored' then
    delete from private.blacklist where value_hmac = s.whatsapp_hmac
      or value_hmac in (select id_number_hmac from private.seller_identities where seller_id = s.id);
    update public.profiles set status = 'active' where id = s.user_id;
  end if;

  next_status := case p_decision when 'approved' then 'verified' when 'rejected' then 'rejected' when 'resubmit' then 'draft'
    when 'warned' then s.status
    -- Une boutique rétablie n'est visible que si sa pièce validée existe toujours ; sinon elle en envoie une nouvelle
    when 'restored' then case when exists (select 1 from private.seller_identities where seller_id = s.id and decision = 'approved')
      then 'verified' when exists (select 1 from private.seller_identities where seller_id = s.id and decision is null)
      then 'pending' else 'draft' end
    else p_decision end;
  update public.sellers set status = next_status, updated_at = now() where id = s.id;
  update private.seller_private set rejection_reason = case when next_status = 'verified' then null else why end,
      verified_at = case when p_decision = 'approved' then now() else verified_at end,
      verified_by = case when p_decision = 'approved' then uid else verified_by end where seller_id = s.id;
  insert into private.moderation_actions (actor_id, target_type, target_id, action, reason) values (uid, 'seller', s.id,
    case p_decision when 'approved' then 'approve' when 'rejected' then 'reject' when 'warned' then 'warn'
      when 'suspended' then 'suspend' when 'banned' then 'ban' when 'restored' then 'restore' else 'resubmit' end, why);
  perform private.log_action('seller.' || p_decision, 'seller', s.id, s.country_code, jsonb_build_object('reason', why));
  perform private.notify(s.user_id, case when p_decision in ('approved','rejected','resubmit') then 'verification' else 'moderation' end,
    case p_decision when 'approved' then 'Votre boutique est vérifiée' when 'rejected' then 'Votre boutique est refusée'
      when 'resubmit' then 'Envoyez une nouvelle pièce d’identité' when 'warned' then 'Avertissement de Gapin'
      when 'restored' then 'Votre boutique est rétablie' else 'Votre boutique est suspendue' end, why, null);
end $$;

-- Un compte suspendu ou banni ne garde pas de boutique visible
create function private.profile_blocked() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.sellers set status = 'suspended', updated_at = now()
    where id = (select seller_id from private.seller_private where user_id = new.id) and status not in ('suspended','banned');
  return null;
end $$;
create trigger profile_blocked after update of status on public.profiles
  for each row when (new.status <> 'active' and old.status = 'active') execute function private.profile_blocked();
-- Une boutique qui n'est plus vérifiée quitte « À la une »
create function private.leave_featured() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.featured_sellers set status = 'ended', ends_at = now() where seller_id = new.id and status in ('active','scheduled');
  return null;
end $$;
create trigger leave_featured after update of status, deleted_at on public.sellers
  for each row when (new.status <> 'verified' or new.deleted_at is not null) execute function private.leave_featured();

-- 11. Produits et avis retirés par l'équipe
create or replace function private.moderate_product(p_product uuid, p_remove boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); cc char(2) := private.target_country('product', p_product); p record;
begin
  perform private.require_permission('reports', cc);
  select x.id, x.title, x.status, sp.user_id into p from public.products x
    join private.seller_private sp on sp.seller_id = x.seller_id where x.id = p_product and x.deleted_at is null for update of x;
  if not found then perform private.fail('not_found'); end if;
  if p.user_id = uid then perform private.fail('own_shop'); end if;
  if coalesce(length(btrim(p_reason)), 0) < 3 then perform private.fail('reason_required'); end if;
  if p_remove = (p.status = 'removed') then perform private.fail('bad_status'); end if;
  update public.products set status = case when p_remove then 'removed' else 'active' end where id = p.id;
  insert into private.moderation_actions (actor_id, target_type, target_id, action, reason)
    values (uid, 'product', p.id, case when p_remove then 'hide' else 'restore' end, btrim(p_reason));
  perform private.log_action(case when p_remove then 'product.hide' else 'product.restore' end, 'product', p.id, cc,
    jsonb_build_object('reason', btrim(p_reason)));
  perform private.notify(p.user_id, 'moderation', case when p_remove then 'Produit retiré : ' else 'Produit rétabli : ' end || p.title,
    btrim(p_reason), null);
end $$;
create function private.moderate_review(p_review uuid, p_hide boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare cc char(2) := private.target_country('review', p_review);
begin
  perform private.require_permission('reports', cc);
  if exists (select 1 from public.reviews r join private.seller_private sp on sp.seller_id = r.seller_id
      where r.id = p_review and sp.user_id = (select auth.uid())) then perform private.fail('own_shop'); end if;
  if coalesce(length(btrim(p_reason)), 0) < 3 then perform private.fail('reason_required'); end if;
  update public.reviews set status = case when p_hide then 'hidden' else 'published' end where id = p_review;
  insert into private.moderation_actions (actor_id, target_type, target_id, action, reason)
    values ((select auth.uid()), 'review', p_review, case when p_hide then 'hide' else 'restore' end, btrim(p_reason));
  perform private.log_action(case when p_hide then 'review.hide' else 'review.restore' end, 'review', p_review, cc,
    jsonb_build_object('reason', btrim(p_reason)));
end $$;
create function private.handle_report(p_report uuid, p_status text, p_resolution text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  select * into r from public.reports where id = p_report for update;
  perform private.require_permission('reports', r.country_code);
  if p_status is null or p_status not in ('in_review','closed') or r.status = 'closed' then perform private.fail('bad_status'); end if;
  if p_status = 'closed' and coalesce(length(btrim(p_resolution)), 0) < 3 then perform private.fail('reason_required'); end if;
  if r.reporter_id = (select auth.uid()) then perform private.fail('own_report'); end if;
  update public.reports set status = p_status, resolution = nullif(btrim(p_resolution), ''),
    handled_by = (select auth.uid()), handled_at = now() where id = p_report;
  perform private.log_action('report.' || p_status, 'report', p_report, r.country_code, jsonb_build_object('resolution', p_resolution));
end $$;

-- 12. Suppression définitive : le nom exact de la boutique sert de confirmation
create function private.delete_seller(p_seller uuid, p_confirm_name text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.sellers;
begin
  select * into s from public.sellers where id = p_seller and deleted_at is null for update;
  perform private.require_permission('del', s.country_code);
  if p_confirm_name is distinct from s.shop_name then perform private.fail('confirmation_mismatch'); end if;
  if coalesce(length(btrim(p_reason)), 0) < 3 then perform private.fail('reason_required'); end if;
  if exists (select 1 from private.seller_private where seller_id = s.id and user_id = (select auth.uid())) then
    perform private.fail('own_shop'); end if;
  update public.products set deleted_at = now() where seller_id = s.id and deleted_at is null;
  insert into private.moderation_actions (actor_id, target_type, target_id, action, reason)
    values ((select auth.uid()), 'seller', s.id, 'delete', btrim(p_reason));
  perform private.log_action('seller.delete', 'seller', s.id, s.country_code,
    jsonb_build_object('shop_name', s.shop_name, 'reason', btrim(p_reason)));
  -- Détacher le compte ferme la boutique et date la suppression des pièces (déclencheur close_orphan_shop)
  update private.seller_private set user_id = null where seller_id = s.id;
end $$;
-- Le numéro WhatsApp d'une boutique fermée redevient libre
create or replace function private.close_orphan_shop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null and old.user_id is not null then
    update public.sellers set deleted_at = coalesce(deleted_at, now()) where id = new.seller_id;
    update private.seller_private set whatsapp_hmac = null where seller_id = new.seller_id;
    update private.seller_identities set purge_after = coalesce(purge_after, current_date + 90) where seller_id = new.seller_id;
  end if;
  return new;
end $$;

-- 13. Portes d'entrée et droits
create function public.create_my_shop(p_user uuid, p_id uuid, p_name text, p_country char(2), p_market uuid, p_stall text,
  p_whatsapp bytea, p_whatsapp_hmac bytea, p_category uuid) returns uuid
language sql set search_path = '' as $$
  select private.create_shop(p_id, p_user, p_name, p_country, p_market, p_stall, p_whatsapp, p_whatsapp_hmac, p_category) $$;
create function public.change_shop_identity(p_user uuid, p_name text, p_market uuid, p_whatsapp bytea, p_whatsapp_hmac bytea) returns uuid
language sql set search_path = '' as $$ select private.change_shop_identity(p_user, p_name, p_market, p_whatsapp, p_whatsapp_hmac) $$;
create function public.open_identity(p_seller uuid)
returns table (id_type text, id_number_enc bytea, id_expiry date, front_key text, back_key text, selfie_key text,
  decision text, submitted_at timestamptz, whatsapp_enc bytea)
language sql set search_path = '' as $$ select * from private.open_identity(p_seller) $$;
create function public.moderate_review(p_review uuid, p_hide boolean, p_reason text) returns void
language sql set search_path = '' as $$ select private.moderate_review(p_review, p_hide, p_reason) $$;
create function public.handle_report(p_report uuid, p_status text, p_resolution text default null) returns void
language sql set search_path = '' as $$ select private.handle_report(p_report, p_status, p_resolution) $$;
create function public.delete_seller(p_seller uuid, p_confirm_name text, p_reason text) returns void
language sql set search_path = '' as $$ select private.delete_seller(p_seller, p_confirm_name, p_reason) $$;

create function private.expose(p_name text, p_role text) returns void language plpgsql set search_path = '' as $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public','private') and p.proname = p_name loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    execute format('grant execute on function %s to %s', f.sig, p_role);
  end loop;
end $$;
revoke execute on all functions in schema private from public;
do $$
declare f text;
begin
  foreach f in array array['open_identity','moderate_review','handle_report','delete_seller'] loop
    perform private.expose(f, 'authenticated'); end loop;
  foreach f in array array['create_my_shop','create_shop','change_shop_identity'] loop
    perform private.expose(f, 'service_role'); end loop;
end $$;
