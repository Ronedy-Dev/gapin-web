-- Gapin, lot 1 : fonctions du back-office, recherche, notifications (cahier §4.6 et §7.3).
-- Chaque fonction revérifie le droit et le pays, puis écrit au journal.

-- 1. Équipe ------------------------------------------------------------------
-- À appeler à chaque page du back-office. La première connexion complète accepte l'invitation.
create function private.staff_context() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me private.staff; r private.roles;
begin
  select * into me from private.staff where user_id = (select auth.uid()) for update;
  if not found then return '{"state": "not_staff"}'; end if;
  if me.status = 'suspended' then return '{"state": "blocked"}'; end if;
  if me.status = 'invited' and me.invite_expires_at < now() then return '{"state": "invite_expired"}'; end if;
  if not coalesce(auth.jwt() -> 'amr' @> '[{"method": "password"}]', false) then
    return jsonb_build_object('state', 'password_required', 'language', me.language); end if;
  if auth.jwt() ->> 'aal' is distinct from 'aal2' then
    return jsonb_build_object('state', 'mfa_required', 'language', me.language); end if;
  if me.status = 'invited' then
    update private.staff set status = 'active', invite_expires_at = null where user_id = me.user_id;
    perform private.log_action('staff.join', 'staff', me.user_id, null);
  end if;
  if private.staff_id() is null then return '{"state": "expired"}'; end if;
  select * into r from private.roles where id = me.role_id;
  return jsonb_build_object('state', 'ok', 'name', me.full_name, 'language', me.language, 'role', r.name, 'is_super', r.is_locked,
    'permissions', case when r.is_locked then
        '["dashboard","stats","vendors","validate","ids","enroll","reports","suspend","del","featured","notify","team","config","settings","audit"]'::jsonb
      else (select coalesce(jsonb_agg(permission order by permission), '[]') from private.role_permissions where role_id = r.id) end,
    'countries', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'name', c.name) order by c.name), '[]')
      from public.countries c where r.is_locked or c.code in (select country_code from private.staff_countries where user_id = me.user_id)));
end $$;

-- Règles communes : on ne donne jamais plus que ce qu'on a, et on ne touche ni à soi-même ni au super admin
create function private.check_grant(p_target uuid, p_role uuid, p_countries text[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_permission('team') then perform private.fail('not_allowed'); end if;
  if p_target = private.staff_id() then perform private.fail('own_account'); end if;
  if private.is_super() then return; end if;
  if exists (select 1 from private.staff s join private.roles r on r.id = s.role_id where s.user_id = p_target and r.is_locked)
     or exists (select 1 from private.roles where id = p_role and is_locked)
     or exists (select 1 from private.role_permissions where role_id = p_role and not private.has_permission(permission))
     or exists (select 1 from unnest(p_countries) c where c not in (select private.my_countries('team')))
     or exists (select 1 from private.staff_countries where user_id = p_target
                and country_code not in (select private.my_countries('team')))
     -- Un membre sans pays n'est rattaché à personne : seul le super admin s'en occupe
     or (p_target is not null and exists (select 1 from private.staff where user_id = p_target)
         and not exists (select 1 from private.staff_countries where user_id = p_target))
  then perform private.fail('not_allowed'); end if;
end $$;
create function private.put_countries(p_user uuid, p_countries text[]) returns void
language sql security definer set search_path = '' as $$
  delete from private.staff_countries where user_id = p_user;
  insert into private.staff_countries select distinct p_user, c::char(2) from unnest(p_countries) c;
$$;
-- Le compte vient d'être créé par le serveur (API d'administration), qui envoie ensuite l'invitation
create function private.invite_staff(p_user uuid, p_name text, p_role uuid, p_countries text[], p_language text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_grant(p_user, p_role, p_countries);
  if not private.is_super() and coalesce(cardinality(p_countries), 0) = 0 then perform private.fail('country_required'); end if;
  if not exists (select 1 from auth.users where id = p_user and last_sign_in_at is null and created_at > now() - interval '10 minutes')
     or exists (select 1 from public.profiles where id = p_user) then perform private.fail('not_allowed'); end if;
  insert into private.staff (user_id, role_id, full_name, language, invited_by)
    values (p_user, p_role, btrim(p_name), p_language, (select auth.uid()));
  perform private.put_countries(p_user, p_countries);
  perform private.log_action('staff.invite', 'staff', p_user, p_countries[1]::char(2),
    jsonb_build_object('name', p_name, 'role', (select name from private.roles where id = p_role), 'countries', p_countries));
end $$;
create function private.set_staff(p_user uuid, p_role uuid, p_countries text[], p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_grant(p_user, p_role, p_countries);
  if p_status not in ('active','suspended') then perform private.fail('bad_status'); end if;
  if not private.is_super() and coalesce(cardinality(p_countries), 0) = 0 then perform private.fail('country_required'); end if;
  update private.staff set role_id = p_role, status = case when status = 'invited' and p_status = 'active' then status else p_status end
    where user_id = p_user;
  if not found then perform private.fail('not_found'); end if;
  perform private.put_countries(p_user, p_countries);
  -- Suspension : ses sessions ouvertes tombent tout de suite
  if p_status = 'suspended' then delete from auth.sessions where user_id = p_user; end if;
  perform private.log_action('staff.update', 'staff', p_user, p_countries[1]::char(2),
    jsonb_build_object('role', (select name from private.roles where id = p_role), 'countries', p_countries, 'status', p_status));
end $$;
create function private.set_my_language(p_language text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update private.staff set language = p_language where user_id = private.staff_id();
  if not found then perform private.fail('not_allowed'); end if;
end $$;
create function private.list_staff() returns table (user_id uuid, full_name text, email text, role_id uuid, role text,
  is_super boolean, countries text[], language text, status text, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.has_permission('team') then perform private.fail('not_allowed'); end if;
  return query select s.user_id, s.full_name, u.email::text, r.id, r.name, r.is_locked,
      array(select sc.country_code::text from private.staff_countries sc where sc.user_id = s.user_id order by 1),
      s.language, s.status, u.last_sign_in_at
    from private.staff s join private.roles r on r.id = s.role_id join auth.users u on u.id = s.user_id
    where private.is_super() or s.user_id = private.staff_id()
       or exists (select 1 from private.staff_countries sc where sc.user_id = s.user_id and sc.country_code in (select private.my_countries('team')))
    order by s.full_name;
end $$;
create function private.list_roles() returns table (id uuid, name text, is_super boolean, permissions text[], members int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.has_permission('team') then perform private.fail('not_allowed'); end if;
  return query select r.id, r.name, r.is_locked,
      array(select rp.permission from private.role_permissions rp where rp.role_id = r.id order by 1),
      (select count(*)::int from private.staff s where s.role_id = r.id)
    from private.roles r order by r.is_locked desc, r.name;
end $$;
-- Rôles : réservés au super admin (cahier : « droits cochés un par un par le super admin »)
create function private.save_role(p_id uuid, p_name text, p_permissions text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare rid uuid := p_id;
begin
  if not private.is_super() then perform private.fail('not_allowed'); end if;
  if rid is null then
    insert into private.roles (name, created_by) values (btrim(p_name), (select auth.uid())) returning id into rid;
  else
    update private.roles set name = btrim(p_name) where id = rid;
    if not found then perform private.fail('not_found'); end if;
  end if;
  delete from private.role_permissions where role_id = rid;
  insert into private.role_permissions select distinct rid, p from unnest(p_permissions) p;
  perform private.log_action('role.save', 'role', rid, null, jsonb_build_object('name', p_name, 'permissions', p_permissions));
  return rid;
end $$;
create function private.delete_role(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super() then perform private.fail('not_allowed'); end if;
  if exists (select 1 from private.staff where role_id = p_id) then perform private.fail('role_in_use'); end if;
  delete from private.roles where id = p_id;
  if not found then perform private.fail('not_found'); end if;
  perform private.log_action('role.delete', 'role', p_id, null);
end $$;
-- Premier super admin : serveur seulement, et une seule fois
create function private.create_first_admin(p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  lock table private.staff in exclusive mode;
  if exists (select 1 from private.staff s join private.roles r on r.id = s.role_id where r.is_locked) then
    perform private.fail('already_done'); end if;
  insert into private.staff (user_id, role_id, full_name) select p_user, id, btrim(p_name) from private.roles where is_locked;
  perform private.log_action('staff.first_admin', 'staff', p_user, null);
end $$;

-- 2. Pays, marchés, catégories, réglages --------------------------------------
create function private.save_country(p_code char(2), p_status text, p_product_quota int, p_featured_slots int,
  p_id_types text[], p_phase int) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.countries;
begin
  perform private.require_permission('config', p_code);
  select * into c from public.countries where code = p_code for update;
  if p_phase is distinct from c.phase and not private.is_super() then perform private.fail('not_allowed'); end if;
  update public.countries set status = p_status, product_quota = p_product_quota, featured_slots = p_featured_slots,
    accepted_id_types = p_id_types, phase = p_phase,
    opened_at = case when p_status = 'open' then coalesce(opened_at, current_date) else opened_at end where code = p_code;
  perform private.log_action('country.update', 'country', null, p_code,
    jsonb_build_object('status', p_status, 'quota', p_product_quota, 'slots', p_featured_slots, 'phase', p_phase, 'id_types', p_id_types));
end $$;
create function private.add_country(p_code char(2), p_name text, p_currency char(3), p_prefix text, p_languages text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super() then perform private.fail('not_allowed'); end if;
  if p_code !~ '^[A-Z]{2}$' or p_currency !~ '^[A-Z]{3}$' or p_prefix !~ '^\+[0-9]{1,4}$' then perform private.fail('invalid_data'); end if;
  insert into public.countries (code, name, currency, phone_prefix, languages) values (p_code, btrim(p_name), p_currency, p_prefix, p_languages);
  perform private.log_action('country.add', 'country', null, p_code);
end $$;
create function private.save_market(p_id uuid, p_country char(2), p_city text, p_name text, p_slug text,
  p_lat numeric, p_lng numeric, p_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid; mid uuid := p_id;
begin
  perform private.require_permission('config', p_country);
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then perform private.fail('invalid_data'); end if;
  insert into public.cities (country_code, name) values (p_country, btrim(p_city)) on conflict (country_code, name) do nothing;
  select id into cid from public.cities where country_code = p_country and name = btrim(p_city);
  if mid is null then
    insert into public.markets (city_id, name, slug, lat, lng, active)
      values (cid, btrim(p_name), p_slug, p_lat, p_lng, p_active) returning id into mid;
  else
    -- Le marché doit déjà appartenir à ce pays
    update public.markets m set city_id = cid, name = btrim(p_name), slug = p_slug, lat = p_lat, lng = p_lng, active = p_active
      where m.id = mid and exists (select 1 from public.cities c where c.id = m.city_id and c.country_code = p_country);
    if not found then perform private.fail('not_found'); end if;
  end if;
  perform private.log_action('market.save', 'market', mid, p_country, jsonb_build_object('name', p_name, 'active', p_active));
  return mid;
end $$;
-- Les catégories valent pour tous les pays : super admin, ou droit config
create function private.save_category(p_id uuid, p_name text, p_slug text, p_position int, p_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid := p_id;
begin
  if not private.has_permission('config') then perform private.fail('not_allowed'); end if;
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then perform private.fail('invalid_data'); end if;
  if cid is null then
    insert into public.categories (name, slug, position, active) values (btrim(p_name), p_slug, p_position, p_active) returning id into cid;
  else
    update public.categories set name = btrim(p_name), slug = p_slug, position = p_position, active = p_active where id = cid;
    if not found then perform private.fail('not_found'); end if;
  end if;
  perform private.log_action('category.save', 'category', cid, null, jsonb_build_object('name', p_name, 'active', p_active));
  return cid;
end $$;
create function private.get_settings() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_permission('settings') then perform private.fail('not_allowed'); end if;
  return (select jsonb_object_agg(key, value) from private.platform_settings);
end $$;
create function private.update_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare old jsonb;
begin
  if not private.has_permission('settings') then perform private.fail('not_allowed'); end if;
  if p_key in ('maintenance_mode','phase2_thresholds','code_channels') and not private.is_super() then perform private.fail('not_allowed'); end if;
  if not coalesce(case
      when p_key = 'maintenance_mode' then jsonb_typeof(p_value) = 'boolean'
      when p_key = 'identity_purge_days' then jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric between 1 and 90
      when p_key in ('verification_delay_hours','cost_alert_monthly') then jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric > 0
      when p_key = 'code_channels' then jsonb_typeof(p_value) = 'array' and jsonb_array_length(p_value) between 1 and 3
        and p_value <@ '["whatsapp","sms","email"]'
      when p_key = 'terms_version' then jsonb_typeof(p_value) = 'string' and length(p_value #>> '{}') between 1 and 30
      when p_key = 'phase2_thresholds' then jsonb_typeof(p_value) = 'object' end, false) then perform private.fail('invalid_data'); end if;
  select value into old from private.platform_settings where key = p_key for update;
  update private.platform_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform private.log_action('setting.update', 'setting', null, null, jsonb_build_object('key', p_key, 'from', old, 'to', p_value));
end $$;
-- Ce que toute application doit savoir au démarrage
create function private.platform_status() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('maintenance', private.setting('maintenance_mode'), 'terms_version', private.setting('terms_version'),
    'code_channels', private.setting('code_channels')) $$;

-- 3. À la une et envois groupés ------------------------------------------------
create function private.set_featured(p_seller uuid, p_position int, p_days int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.sellers; slots int; fid uuid;
begin
  select * into s from public.sellers where id = p_seller and deleted_at is null;
  perform private.require_permission('featured', s.country_code);
  select featured_slots into slots from public.countries where code = s.country_code for update;
  if s.status <> 'verified' then perform private.fail('bad_status'); end if;
  if p_position not between 1 and slots or p_days not between 1 and 30 then perform private.fail('invalid_data'); end if;
  update public.featured_sellers set status = 'ended' where country_code = s.country_code and status = 'active' and ends_at <= now();
  if exists (select 1 from public.featured_sellers where status = 'active' and (seller_id = s.id
       or (country_code = s.country_code and position = p_position))) then perform private.fail('slot_taken'); end if;
  insert into public.featured_sellers (country_code, seller_id, position, source, status, starts_at, ends_at, created_by)
    values (s.country_code, s.id, p_position, 'admin', 'active', now(), now() + make_interval(days => p_days), (select auth.uid()))
    returning id into fid;
  perform private.log_action('featured.set', 'seller', s.id, s.country_code, jsonb_build_object('position', p_position, 'days', p_days));
  perform private.notify((select user_id from private.seller_private where seller_id = s.id), 'featured', 'Votre boutique est à la une', null, null);
  return fid;
end $$;
create function private.end_featured(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.featured_sellers;
begin
  select * into f from public.featured_sellers where id = p_id for update;
  perform private.require_permission('featured', f.country_code);
  update public.featured_sellers set status = 'ended', ends_at = least(ends_at, now()) where id = p_id;
  perform private.log_action('featured.end', 'seller', f.seller_id, f.country_code);
end $$;
-- Lot 1 : dans l'application seulement. Push, WhatsApp, SMS et e-mail attendent leurs comptes d'envoi.
create function private.send_broadcast(p_country char(2), p_audience text, p_channel text, p_message text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.require_permission('notify', p_country);
  if p_channel <> 'app' then perform private.fail('channel_unavailable'); end if;
  if p_audience not in ('clients','sellers','all') or coalesce(length(btrim(p_message)), 0) not between 2 and 1000 then
    perform private.fail('invalid_data'); end if;
  if not private.hit('broadcast:' || p_country, 5, interval '1 day') then perform private.fail('rate_limited'); end if;
  insert into public.notifications (user_id, kind, title, body)
    select p.id, 'message', 'Message de Gapin', btrim(p_message) from public.profiles p
      left join private.seller_private sp on sp.user_id = p.id
      where p.country_code = p_country and p.status = 'active' and p.deleted_at is null
        and (p_audience = 'all' or (p_audience = 'sellers') = (sp.seller_id is not null));
  get diagnostics n = row_count;
  insert into private.broadcasts (country_code, audience, channel, message, recipients, created_by)
    values (p_country, p_audience, p_channel, btrim(p_message), n, (select auth.uid()));
  perform private.log_action('broadcast.send', 'broadcast', null, p_country, jsonb_build_object('audience', p_audience, 'recipients', n));
  return n;
end $$;

-- 4. Lectures du back-office ---------------------------------------------------
create function private.seller_card(p_seller uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.sellers;
begin
  select * into s from public.sellers where id = p_seller;
  if s.id is null or s.country_code not in (select private.my_countries('vendors','validate','reports','suspend')) then
    perform private.fail('not_allowed'); end if;
  return to_jsonb(s) || (select jsonb_build_object('verified_at', sp.verified_at, 'rejection_reason', sp.rejection_reason,
      'account_status', (select status from public.profiles where id = sp.user_id),
      'identity', (select jsonb_build_object('type', i.id_type, 'expiry', i.id_expiry, 'submitted_at', i.submitted_at, 'decision', i.decision)
        from private.seller_identities i where i.seller_id = s.id order by i.submitted_at desc limit 1),
      'contacts_30d', (select count(*) from public.contacts where seller_id = s.id and created_at > now() - interval '30 days'),
      'reports_open', (select count(*) from public.reports where status <> 'closed' and target_id = s.id),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('action', m.action, 'reason', m.reason, 'at', m.created_at,
          'by', (select full_name from private.staff where user_id = m.actor_id)) order by m.created_at desc), '[]')
        from private.moderation_actions m where m.target_type = 'seller' and m.target_id = s.id))
    from private.seller_private sp where sp.seller_id = s.id);
end $$;
create function private.read_audit(p_country char(2), p_before bigint, p_limit int)
returns table (id bigint, actor text, action text, entity_type text, entity_id uuid, country_code char(2), details jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.has_permission('audit', p_country) then perform private.fail('not_allowed'); end if;
  return query select a.id, (select s.full_name from private.staff s where s.user_id = a.actor_id), a.action, a.entity_type,
      a.entity_id, a.country_code, a.details, a.created_at from private.audit_logs a
    where (p_before is null or a.id < p_before)
      and case when p_country is not null then a.country_code = p_country
               else private.is_super() or a.country_code in (select private.my_countries('audit')) end
    order by a.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;
create function private.dashboard(p_country char(2), p_days int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365)); cc char(2)[];
begin
  cc := case when p_country is null then array(select private.my_countries('dashboard','stats'))
             else array(select c from private.my_countries('dashboard','stats') c where c = p_country) end;
  if cardinality(cc) = 0 then perform private.fail('not_allowed'); end if;
  return jsonb_build_object(
    'clients', (select count(*) from public.profiles where country_code = any (cc) and deleted_at is null),
    'new_clients', (select count(*) from public.profiles where country_code = any (cc) and created_at > since),
    'sellers', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.sellers
      where country_code = any (cc) and deleted_at is null group by status) x),
    'reports_open', (select count(*) from public.reports where country_code = any (cc) and status <> 'closed'),
    'contacts_per_day', (select coalesce(jsonb_object_agg(d, n), '{}') from (select c.created_at::date d, count(*) n
      from public.contacts c join public.sellers s on s.id = c.seller_id
      where s.country_code = any (cc) and c.created_at > since group by 1) x),
    'top_sellers', (select coalesce(jsonb_agg(x), '[]') from (select s.id, s.shop_name, count(*) contacts
      from public.contacts c join public.sellers s on s.id = c.seller_id
      where s.country_code = any (cc) and c.created_at > since group by s.id order by 3 desc limit 10) x),
    'empty_searches', (select coalesce(jsonb_agg(x), '[]') from (select query, count(*) times from private.search_queries
      where country_code = any (cc) and results_count = 0 and created_at > since group by query order by 2 desc limit 20) x));
end $$;

-- 5. Recherche : pluriels, accents et fautes de frappe. Les règles de lecture s'appliquent (security invoker).
create function public.search_products(p_country char(2), p_query text default null, p_category uuid default null,
  p_market uuid default null, p_price_min int default null, p_price_max int default null, p_size text default null,
  p_color text default null, p_condition text default null, p_sort text default 'recent', p_limit int default 20,
  p_after_id uuid default null, p_after_at timestamptz default null, p_after_price int default null)
returns table (id uuid, title text, price int, price_negotiable boolean, currency char(3), condition text, status text,
  image_key text, seller_id uuid, shop_name text, shop_slug text, market_name text, country_code char(2), created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with q as (select nullif(lower(btrim(left(p_query, 80))), '') as t)
  select p.id, p.title, p.price, p.price_negotiable, p.currency, p.condition, p.status,
    (select i.storage_key from public.product_images i where i.product_id = p.id order by i.position limit 1),
    s.id, s.shop_name, s.slug, m.name, s.country_code, p.created_at
  from public.products p join public.sellers s on s.id = p.seller_id
    left join public.markets m on m.id = s.market_id cross join q
  where s.country_code = p_country and s.status = 'verified' and s.deleted_at is null
    and p.status in ('active','sold_out') and p.deleted_at is null
    and (p_category is null or p.category_id = p_category) and (p_market is null or s.market_id = p_market)
    and (p_price_min is null or p.price >= p_price_min) and (p_price_max is null or p.price <= p_price_max)
    and (p_size is null or p_size = any (p.sizes)) and (p_color is null or p_color = any (p.colors))
    and (p_condition is null or p.condition = p_condition)
    and (q.t is null or p.search @@ websearch_to_tsquery('french', extensions.unaccent(q.t))
      or extensions.word_similarity(extensions.unaccent(q.t), lower(extensions.unaccent(p.title))) > 0.45)
    and (p_after_id is null or case p_sort
      when 'price_asc'  then (coalesce(p.price, 2147483647), p.id) > (coalesce(p_after_price, 2147483647), p_after_id)
      when 'price_desc' then (coalesce(p.price, -1), p.id) < (coalesce(p_after_price, -1), p_after_id)
      else (p.created_at, p.id) < (p_after_at, p_after_id) end)
  order by
    case when p_sort = 'price_asc' then coalesce(p.price, 2147483647) end asc,
    case when p_sort = 'price_desc' then coalesce(p.price, -1) end desc,
    case when p_sort = 'price_asc' then p.id end asc,
    case when p_sort = 'price_desc' then p.id end desc,
    p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 40)
$$;
create function private.log_search(p_country char(2), p_query text, p_results int, p_ip_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare t text := lower(btrim(left(p_query, 80)));
begin
  if length(t) < 2 or p_results is null or p_results < 0 or not private.hit('search:' || p_ip_hash, 60, interval '1 minute') then return; end if;
  insert into private.search_queries (query, results_count, country_code) values (t, p_results, p_country);
end $$;

-- 6. Notifications des applications ---------------------------------------------
create function private.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active_user() then perform private.fail('not_allowed'); end if;
  insert into private.push_tokens (token, user_id, platform) values (p_token, (select auth.uid()), p_platform)
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end $$;
create function private.remove_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from private.push_tokens where token = p_token and user_id = (select auth.uid()) $$;

-- 7. Codes de connexion : limites et voie choisie, sans jamais stocker ni numéro ni code --------
-- p_target et p_ip sont des empreintes calculées par le serveur.
create function private.begin_code(p_target text, p_ip text, p_channel text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.setting('code_channels') ? p_channel, false) then perform private.fail('channel_unavailable'); end if;
  if not private.hit('code_try:' || p_target, 5, interval '1 hour')
     or (p_ip is not null and not private.hit('code_ip:' || p_ip, 20, interval '1 hour')) then
    perform private.fail('rate_limited'); end if;
  -- Laissez-passer lu par le hook d'envoi : sans lui, aucun message ne part
  insert into private.rate_limits as r (key, note) values ('code_pass:' || p_target, p_channel)
    on conflict (key) do update set note = excluded.note, window_start = now(), hits = 1;
end $$;
-- Rend la voie demandée, une seule fois et pendant 2 minutes
create function private.take_code_channel(p_target text) returns text
language sql security definer set search_path = '' as $$
  delete from private.rate_limits where key = 'code_pass:' || p_target and window_start > now() - interval '2 minutes' returning note $$;
create function private.begin_verify(p_target text, p_ip text) returns boolean
language sql security definer set search_path = '' as $$
  select private.hit('verify:' || p_target, 8, interval '15 minutes')
     and (p_ip is null or private.hit('verify_ip:' || p_ip, 40, interval '15 minutes')) $$;
create function private.verify_ok(p_target text) returns void language sql security definer set search_path = '' as $$
  delete from private.rate_limits where key in ('verify:' || p_target, 'code_try:' || p_target) $$;

-- Appelé par Supabase Auth avant chaque jeton, pour le web, Android et iOS
create function private.access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := (event ->> 'user_id')::uuid; method text := event ->> 'authentication_method'; staff text; refusal text;
begin
  select status into staff from private.staff where user_id = uid;
  if staff is not null then
    if staff = 'suspended' then refusal := 'account_blocked'; end if;
  elsif coalesce(method, '') not in ('otp','magiclink','email/signup','token_refresh') then
    refusal := 'password_not_allowed';                                    -- clients et vendeurs : code seulement
  elsif method <> 'token_refresh' and not private.setting('code_channels') ? 'email'
      and exists (select 1 from auth.users where id = uid and phone_confirmed_at is null) then refusal := 'channel_unavailable';
  elsif exists (select 1 from public.profiles where id = uid and status <> 'active') then refusal := 'account_blocked';
  elsif method in ('otp','magiclink','email/signup') and not exists (select 1 from auth.users where id = uid
      and greatest(confirmation_sent_at, recovery_sent_at, phone_change_sent_at, email_change_sent_at) > now() - interval '10 minutes')
    then refusal := 'code_expired';                                       -- 10 minutes, quel que soit le réglage du projet
  end if;
  if refusal is not null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', refusal)); end if;
  return jsonb_build_object('claims', event -> 'claims');
end $$;

-- 8. Ménage quotidien ------------------------------------------------------------
create function private.housekeeping() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s record; expired int := 0; ended int;
begin
  -- Pièce expirée : la boutique est retirée jusqu'à l'envoi d'une nouvelle pièce
  for s in select x.id, x.country_code, sp.user_id from public.sellers x join private.seller_private sp on sp.seller_id = x.id
      join private.seller_identities i on i.seller_id = x.id and i.decision = 'approved'
      where x.status = 'verified' and x.deleted_at is null and i.id_expiry < current_date for update of x loop
    update private.seller_identities set decision = 'resubmit', purge_after = private.purge_date() where seller_id = s.id and decision = 'approved';
    update public.sellers set status = 'draft', updated_at = now() where id = s.id;
    update private.seller_private set rejection_reason = 'Pièce d’identité expirée' where seller_id = s.id;
    perform private.log_action('identity.expired', 'seller', s.id, s.country_code);
    perform private.notify(s.user_id, 'verification', 'Votre pièce d’identité a expiré', 'Envoyez une nouvelle pièce pour rouvrir votre boutique.', null);
    expired := expired + 1;
  end loop;
  update public.featured_sellers set status = 'ended' where status = 'active' and ends_at <= now(); get diagnostics ended = row_count;
  delete from private.rate_limits where window_start < now() - interval '2 days';
  perform private.purge_old_logs();
  return jsonb_build_object('identities_expired', expired, 'featured_ended', ended);
end $$;

-- 9. Portes d'entrée : une enveloppe sans privilège par fonction, générée à l'identique
do $$
declare f record; args text; call text; who text;
  members text[] := array['staff_context','invite_staff','set_staff','set_my_language','list_staff','list_roles','save_role',
    'delete_role','save_country','add_country','save_market','save_category','get_settings','update_setting','set_featured',
    'end_featured','send_broadcast','seller_card','read_audit','dashboard','register_push_token','remove_push_token'];
  server text[] := array['create_first_admin','log_search','begin_code','take_code_channel','begin_verify','verify_ok','housekeeping'];
begin
  for f in select p.proname, p.oid, pg_get_function_arguments(p.oid) a, pg_get_function_result(p.oid) r, p.proargnames names, p.pronargs n
           from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
           where ns.nspname = 'private' and p.proname = any (members || server || array['platform_status']) loop
    call := (select coalesce(string_agg(quote_ident(x), ', '), '') from unnest(f.names[1:f.n]) x);
    execute format('create function public.%I(%s) returns %s language sql set search_path = '''' as $w$ select * from private.%I(%s) $w$',
      f.proname, f.a, f.r, f.proname, call);
    who := case when f.proname = any (server) then 'service_role' when f.proname = 'platform_status' then 'anon, authenticated, service_role' else 'authenticated' end;
    perform private.expose(f.proname, who);
  end loop;
end $$;
revoke all on function public.search_products from public;
grant execute on function public.search_products to anon, authenticated;
revoke execute on all functions in schema private from public;
drop function private.expose(text, text);

grant usage on schema private to supabase_auth_admin;
grant execute on function private.access_token_hook(jsonb) to supabase_auth_admin;
