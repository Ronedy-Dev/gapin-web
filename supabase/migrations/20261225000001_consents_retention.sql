-- Mise en accord avec les textes légaux : accords datés et versionnés, durées d'effacement, export complet.
-- Publier une nouvelle version d'un texte = changer le texte du site et le réglage de version correspondant :
-- chacun est alors invité à accepter de nouveau.
insert into private.platform_settings (key, value) values
  ('seller_rules_version', '"brouillon"'), ('identity_consent_version', '"brouillon"')
on conflict (key) do nothing;

-- 1. Accords : une ligne par personne, texte et version. Effacés avec le compte.
create table private.consents (
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('terms','seller_rules','identity')),
  version     text not null check (length(version) between 1 and 30),
  accepted_at timestamptz not null default now(),
  primary key (user_id, kind, version)
);
alter table private.consents enable row level security;
revoke all on private.consents from public, anon, authenticated;

insert into private.consents (user_id, kind, version, accepted_at)
  select id, 'terms', terms_version, coalesce(terms_accepted_at, now()) from public.profiles where terms_version is not null;

create function private.current_version(p_kind text) returns text
language sql stable security definer set search_path = '' as $$
  select private.setting(case p_kind when 'terms' then 'terms_version' when 'seller_rules' then 'seller_rules_version'
    when 'identity' then 'identity_consent_version' end) #>> '{}' $$;

create function private.has_consent(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.consents where user_id = p_user and kind = p_kind
    and version = private.current_version(p_kind)) $$;

-- Réservé au serveur, qui tient l'identité de la session. La version est celle affichée à l'écran.
create function private.record_consent(p_user uuid, p_kind text, p_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active(p_user) then perform private.fail('not_allowed'); end if;
  if p_version is null or p_version is distinct from private.current_version(p_kind) then
    perform private.fail('consent_outdated'); end if;
  insert into private.consents (user_id, kind, version) values (p_user, p_kind, p_version) on conflict do nothing;
  if p_kind = 'terms' then
    update public.profiles set terms_version = p_version, terms_accepted_at = now()
      where id = p_user and terms_version is distinct from p_version;
  end if;
end $$;

-- L'accord donné à l'inscription entre aussi dans le registre
create function private.keep_signup_consent() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.terms_version is not null then
    insert into private.consents (user_id, kind, version) values (new.id, 'terms', new.terms_version) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger keep_signup_consent after insert on public.profiles for each row execute function private.keep_signup_consent();

-- Pas de boutique sans règles vendeurs acceptées, pas de pièce sans accord : la base le vérifie
create function private.require_seller_rules() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and not private.has_consent(new.user_id, 'seller_rules') then
    raise exception 'consent_required' using errcode = '42501'; end if;
  return new;
end $$;
create trigger require_seller_rules before insert on private.seller_private
  for each row execute function private.require_seller_rules();

create function private.require_identity_consent() returns trigger language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select user_id from private.seller_private where seller_id = new.seller_id);
begin
  if uid is not null and not private.has_consent(uid, 'identity') then
    raise exception 'consent_required' using errcode = '42501'; end if;
  return new;
end $$;
create trigger require_identity_consent before insert on private.seller_identities
  for each row execute function private.require_identity_consent();

-- 2. Versions publiées, et textes que le compte connecté doit (ré)accepter
create or replace function private.platform_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('maintenance', private.setting('maintenance_mode'), 'terms_version', private.setting('terms_version'),
    'seller_rules_version', private.setting('seller_rules_version'),
    'identity_consent_version', private.setting('identity_consent_version'),
    'code_channels', private.setting('code_channels')) $$;

create or replace function private.my_session() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.first_name, 'country', p.country_code, 'has_profile', p.id is not null,
    'login', coalesce('+' || nullif(u.phone, ''), u.email),
    'shop', (select jsonb_build_object('name', s.shop_name, 'slug', s.slug, 'status', s.status)
      from private.seller_private sp join public.sellers s on s.id = sp.seller_id where sp.user_id = u.id and s.deleted_at is null),
    'favorites', (select coalesce(jsonb_agg(f.product_id), '[]') from public.favorites f where f.user_id = u.id),
    'follows', (select coalesce(jsonb_agg(f.seller_id), '[]') from public.follows f where f.user_id = u.id),
    'to_accept', to_jsonb(array_remove(array[
      case when p.id is not null and p.terms_version is distinct from private.current_version('terms') then 'terms' end,
      case when p.id is not null and not private.has_consent(u.id, 'seller_rules') and exists (select 1
        from private.seller_private sp join public.sellers s on s.id = sp.seller_id
        where sp.user_id = u.id and s.deleted_at is null) then 'seller_rules' end], null)))
  from auth.users u left join public.profiles p on p.id = u.id and p.deleted_at is null
  where u.id = (select auth.uid())
$$;

create or replace function private.update_setting(p_key text, p_value jsonb) returns void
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
      when p_key in ('terms_version','seller_rules_version','identity_consent_version') then
        jsonb_typeof(p_value) = 'string' and length(p_value #>> '{}') between 1 and 30
      when p_key = 'phase2_thresholds' then jsonb_typeof(p_value) = 'object' end, false) then perform private.fail('invalid_data'); end if;
  select value into old from private.platform_settings where key = p_key for update;
  update private.platform_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform private.log_action('setting.update', 'setting', null, null, jsonb_build_object('key', p_key, 'from', old, 'to', p_value));
end $$;

-- 3. Durées : contacts 12 mois, signalements 12 mois après clôture, liste des bannis 5 ans
create or replace function private.housekeeping() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s record; expired int := 0; ended int; contacts_old int; reports_old int; banned_old int;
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
  -- La ligne reste pour les statistiques ; elle ne désigne plus personne
  update public.contacts set client_id = null where client_id is not null and created_at < now() - interval '12 months';
  get diagnostics contacts_old = row_count;
  update public.reports set reporter_id = null, comment = null
    where status = 'closed' and coalesce(handled_at, created_at) < now() - interval '12 months'
      and (reporter_id is not null or comment is not null);
  get diagnostics reports_old = row_count;
  delete from private.blacklist where created_at < now() - interval '5 years';
  get diagnostics banned_old = row_count;
  return jsonb_build_object('identities_expired', expired, 'featured_ended', ended, 'contacts_anonymized', contacts_old,
    'reports_anonymized', reports_old, 'blacklist_expired', banned_old);
end $$;

-- 4. Droit d'accès : la boutique, ses produits, la vérification et les accords en font partie.
--    Le numéro WhatsApp, l'adresse et la position, chiffrés, sont ajoutés par le serveur.
create or replace function private.export_my_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); shops uuid[];
begin
  if uid is null then perform private.fail('not_allowed'); end if;
  if not private.hit('export:' || uid, 5, interval '1 day') then perform private.fail('rate_limited'); end if;
  shops := array(select seller_id from private.seller_private where user_id = uid);
  return jsonb_build_object(
    'compte', (select jsonb_build_object('telephone', nullif(u.phone, ''), 'email', u.email, 'cree_le', u.created_at) from auth.users u where u.id = uid),
    'profil', (select to_jsonb(p) - 'id' from public.profiles p where p.id = uid),
    'favoris', (select coalesce(jsonb_agg(jsonb_build_object('produit', p.title, 'le', f.created_at)), '[]')
      from public.favorites f join public.products p on p.id = f.product_id where f.user_id = uid),
    'vendeurs_suivis', (select coalesce(jsonb_agg(jsonb_build_object('boutique', s.shop_name, 'le', f.created_at)), '[]')
      from public.follows f join public.sellers s on s.id = f.seller_id where f.user_id = uid),
    'contacts', (select coalesce(jsonb_agg(jsonb_build_object('boutique', s.shop_name, 'produit', p.title, 'le', c.created_at) order by c.created_at), '[]')
      from public.contacts c join public.sellers s on s.id = c.seller_id left join public.products p on p.id = c.product_id where c.client_id = uid),
    'avis', (select coalesce(jsonb_agg(jsonb_build_object('produit', p.title, 'note', r.rating, 'commentaire', r.comment, 'le', r.created_at)), '[]')
      from private.review_authors a join public.reviews r on r.id = a.review_id join public.products p on p.id = r.product_id where a.client_id = uid),
    'signalements', (select coalesce(jsonb_agg(jsonb_build_object('type', r.target_type, 'commentaire', r.comment, 'le', r.created_at)), '[]')
      from public.reports r where r.reporter_id = uid),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('titre', n.title, 'texte', n.body, 'le', n.created_at)), '[]')
      from public.notifications n where n.user_id = uid),
    'boutique', (select jsonb_build_object('nom', s.shop_name, 'etat', s.status, 'pays', s.country_code,
        'marche', (select name from public.markets where id = s.market_id), 'etal', s.stall_location,
        'description', s.description, 'horaires', s.opening_hours, 'creee_le', s.created_at)
      from public.sellers s where s.id = any (shops) and s.deleted_at is null),
    'produits', (select coalesce(jsonb_agg(jsonb_build_object('titre', p.title, 'description', p.description, 'prix', p.price,
        'devise', p.currency, 'etat', p.status, 'cree_le', p.created_at) order by p.created_at), '[]')
      from public.products p where p.seller_id = any (shops) and p.deleted_at is null),
    'verification', (select coalesce(jsonb_agg(jsonb_build_object('piece', i.id_type, 'expire_le', i.id_expiry,
        'envoyee_le', i.submitted_at, 'decision', i.decision) order by i.submitted_at), '[]')
      from private.seller_identities i where i.seller_id = any (shops)),
    'accords', (select coalesce(jsonb_agg(jsonb_build_object('texte', c.kind, 'version', c.version, 'le', c.accepted_at)
        order by c.accepted_at), '[]') from private.consents c where c.user_id = uid));
end $$;

-- 5. Droits : rien n'est ouvert par défaut ; seul le serveur enregistre un accord
revoke all on function private.current_version(text), private.has_consent(uuid, text), private.record_consent(uuid, text, text),
  private.keep_signup_consent(), private.require_seller_rules(), private.require_identity_consent()
  from public, anon, authenticated;
grant execute on function private.record_consent(uuid, text, text) to service_role;
create function public.record_consent(p_user uuid, p_kind text, p_version text) returns void
language sql set search_path = '' as $$ select private.record_consent(p_user, p_kind, p_version) $$;
revoke all on function public.record_consent(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.record_consent(uuid, text, text) to service_role;
