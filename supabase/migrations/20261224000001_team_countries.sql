-- Gapin, lot 1 : équipe, droits, pays, notifications et réglages (cahier fusionné, §4.6 et §7).
-- S'ajoute aux migrations 20261223000001 à 000005, qui restent inchangées.

-- 1. Pays : ouvert, en préparation ou fermé
alter table public.countries
  add column status            text not null default 'preparing' check (status in ('open','preparing','closed')),
  add column phase             smallint not null default 1 check (phase in (1, 2)),
  add column opened_at         date,
  add column product_quota     smallint not null default 30 check (product_quota between 1 and 1000),
  add column accepted_id_types text[] not null default '{cni,passport,residence_permit,driving_licence}'
    check (cardinality(accepted_id_types) > 0
           and accepted_id_types <@ '{cni,passport,residence_permit,driving_licence}'::text[]);
update public.countries set status = 'open', opened_at = current_date where active;
drop policy read on public.countries;
alter table public.countries drop column active;

-- 2. Colonnes ajoutées aux tables existantes
alter table public.sellers
  add column followers_count int not null default 0,
  add column products_count  int not null default 0;
alter table private.seller_private add column whatsapp_hmac bytea unique;   -- un numéro WhatsApp = une boutique
alter table private.audit_logs add column country_code char(2), add column details jsonb not null default '{}';
create index audit_logs_country on private.audit_logs (country_code, id desc);
alter table public.reviews add column seller_reply_at timestamptz, add column author_name text;
alter table public.reports add column country_code char(2) references public.countries(code);
create index reports_country on public.reports (country_code, status, created_at);
alter table private.search_queries add column country_code char(2) references public.countries(code);
create index search_queries_country on private.search_queries (country_code, created_at desc);
alter table private.moderation_actions drop constraint moderation_actions_action_check;
alter table private.moderation_actions add constraint moderation_actions_action_check
  check (action in ('approve','reject','resubmit','warn','hide','suspend','ban','restore','delete'));
alter table public.profiles add column terms_version text;

-- 3. Équipe : rôles aux droits cochés un par un, limités à des pays
create table private.roles (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(btrim(name)) between 2 and 60),
  is_locked  boolean not null default false,        -- super admin : tous les droits, tous les pays
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index one_locked_role on private.roles (is_locked) where is_locked;
create table private.role_permissions (
  role_id    uuid not null references private.roles(id) on delete cascade,
  permission text not null check (permission in ('dashboard','stats','vendors','validate','ids','enroll','reports',
    'suspend','del','featured','notify','team','config','settings','audit')),
  primary key (role_id, permission)
);

insert into private.roles (name, is_locked) values
  ('Super admin', true), ('Admin pays', false), ('Modérateur', false), ('Agent terrain', false);
insert into private.role_permissions (role_id, permission)
select r.id, p from private.roles r join (values
  ('Admin pays',    array['dashboard','stats','vendors','validate','ids','reports','suspend','featured','notify','audit']),
  ('Modérateur',    array['validate','ids','reports']),
  ('Agent terrain', array['vendors','enroll'])
) v(role, perms) on v.role = r.name cross join lateral unnest(v.perms) p;

alter table private.staff
  add column role_id    uuid references private.roles(id),
  add column full_name  text not null default '' check (length(full_name) <= 80),
  add column status     text not null default 'invited' check (status in ('invited','active','suspended')),
  add column language   text not null default 'fr' check (language in ('fr','en')),
  add column invited_by uuid references auth.users(id) on delete set null,
  add column invite_expires_at timestamptz default now() + interval '30 minutes';
update private.staff s set
  role_id = (select id from private.roles where name =
    case s.role when 'admin' then 'Super admin' when 'moderator' then 'Modérateur' else 'Agent terrain' end),
  status = case when s.active then 'active' else 'suspended' end, invite_expires_at = null;
alter table private.staff alter column role_id set not null;

create table private.staff_countries (
  user_id      uuid not null references private.staff(user_id) on delete cascade,
  country_code char(2) not null references public.countries(code),
  primary key (user_id, country_code)
);

-- 4. Notifications, envois groupés, réglages
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('follower','review','verification','moderation','featured','message')),
  title      text not null check (length(title) <= 120),
  body       text check (length(body) <= 1000),
  link       text check (link like '/%' and link not like '//%'),     -- page de Gapin seulement
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);
create table private.push_tokens (
  token        text primary key check (length(token) between 10 and 400),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  platform     text not null check (platform in ('android','ios','web')),
  last_seen_at timestamptz not null default now()
);
create index push_tokens_user on private.push_tokens (user_id);
create table private.broadcasts (
  id             uuid primary key default gen_random_uuid(),
  country_code   char(2) not null references public.countries(code),
  audience       text not null check (audience in ('clients','sellers','all')),
  channel        text not null check (channel in ('app','push','whatsapp','sms','email')),
  message        text not null check (length(btrim(message)) between 2 and 1000),
  recipients     int not null check (recipients >= 0),
  estimated_cost int not null default 0 check (estimated_cost >= 0),
  created_by     uuid references auth.users(id) on delete set null,
  sent_at        timestamptz not null default now()
);
create table private.platform_settings (
  key        text primary key,
  value      jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into private.platform_settings (key, value) values
  ('phase2_thresholds', '{"active_sellers": 300, "contacts_per_seller": 20, "clients": 5000, "weeks": 4, "min_months": 3, "max_months": 6}'),
  ('verification_delay_hours', '48'),
  ('identity_purge_days', '30'),
  ('cost_alert_monthly', '300000'),
  ('terms_version', '"brouillon"'),
  ('maintenance_mode', 'false'),
  -- Voies d'envoi des codes, dans l'ordre proposé : "whatsapp", "sms", "email"
  ('code_channels', '["email"]');

-- Table technique, hors des 37 du cahier : compteurs contre les abus. Aucun numéro, seulement des empreintes.
create table private.rate_limits (
  key          text primary key,
  hits         int not null default 1,
  window_start timestamptz not null default now(),
  note         text
);

do $$
declare t text;
begin
  foreach t in array array['private.roles','private.role_permissions','private.staff_countries','public.notifications',
    'private.push_tokens','private.broadcasts','private.platform_settings','private.rate_limits'] loop
    execute format('alter table %s enable row level security', t);
    execute format('revoke all on %s from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on %s to service_role', t);
  end loop;
end $$;

-- 5. Aides
create function private.fail(code text) returns void language plpgsql set search_path = '' as $$
begin raise exception '%', code using errcode = case when code = 'not_allowed' then '42501' else 'P0001' end; end $$;

create function private.setting(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from private.platform_settings where key = k $$;

create function private.open_countries() returns setof char(2)
language sql stable security definer set search_path = '' as $$
  select code from public.countries where status = 'open' $$;

create function private.is_active(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = uid and p.status = 'active' and p.deleted_at is null and not coalesce(u.is_anonymous, false)
      and (u.phone_confirmed_at is not null or u.email_confirmed_at is not null));
$$;
create or replace function private.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_active((select auth.uid())) $$;

-- Membre reconnu : actif, mot de passe ET double authentification, session encore ouverte et de moins de 12 h
create function private.staff_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select st.user_id from private.staff st
  join auth.sessions x on x.user_id = st.user_id and x.id = (select (auth.jwt() ->> 'session_id')::uuid)
  where st.user_id = (select auth.uid()) and st.status = 'active'
    and (select auth.jwt() ->> 'aal') = 'aal2'
    and (select auth.jwt() -> 'amr') @> '[{"method": "password"}]'
    and x.created_at > now() - interval '12 hours'
$$;
create function private.is_super() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.staff st join private.roles r on r.id = st.role_id
                 where st.user_id = private.staff_id() and r.is_locked) $$;
-- Pays où l'appelant a au moins un des droits demandés (super admin : tous)
create function private.my_countries(variadic perms text[]) returns setof char(2)
language sql stable security definer set search_path = '' as $$
  with me as (select st.user_id, st.role_id, r.is_locked from private.staff st join private.roles r on r.id = st.role_id
              where st.user_id = private.staff_id())
  select c.code from public.countries c, me where me.is_locked
  union
  select sc.country_code from me join private.staff_countries sc on sc.user_id = me.user_id
  where not me.is_locked and exists (
    select 1 from private.role_permissions rp where rp.role_id = me.role_id and rp.permission = any (perms))
$$;
create function private.has_permission(perm text, country char(2) default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when country is null then exists (select 1 from private.my_countries(perm))
              else country in (select private.my_countries(perm)) end or private.is_super() $$;
create function private.require_permission(perm text, country char(2)) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if country is null or not private.has_permission(perm, country) then perform private.fail('not_allowed'); end if;
  return private.staff_id();
end $$;

-- Journal : écrit dans la même opération que l'action, avec son pays
create function private.log_action(p_action text, p_type text, p_id uuid, p_country char(2), p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare h jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'); addr inet;
begin
  begin addr := nullif(btrim(split_part(h ->> 'x-gapin-ip', ',', 1)), '')::inet; exception when others then addr := null; end;
  insert into private.audit_logs (actor_id, action, entity_type, entity_id, country_code, details, ip, user_agent)
    values ((select auth.uid()), p_action, p_type, p_id, p_country, coalesce(p_details, '{}'), addr, left(h ->> 'x-gapin-agent', 300));
end $$;

create function private.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, link)
  select p_user, p_kind, left(p_title, 120), left(p_body, 1000), p_link
  where exists (select 1 from public.profiles where id = p_user) $$;

-- Compteur à fenêtre fixe : faux quand la limite est dépassée
create function private.hit(p_key text, p_max int, p_window interval, p_note text default null) returns boolean
language sql security definer set search_path = '' as $$
  insert into private.rate_limits as r (key, note) values (p_key, p_note)
  on conflict (key) do update set note = coalesce(excluded.note, r.note),
    hits = case when r.window_start < now() - p_window then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - p_window then now() else r.window_start end
  returning hits <= p_max $$;

-- 6. Il reste toujours au moins un super admin actif ; son rôle ne se modifie pas
create function private.guard_staff() returns trigger language plpgsql security definer set search_path = '' as $$
declare super uuid := (select id from private.roles where is_locked);
begin
  if old.role_id = super and old.status = 'active' and (tg_op = 'DELETE' or new.role_id <> super or new.status <> 'active') then
    perform 1 from private.roles where id = super for update;          -- deux retraits simultanés
    if not exists (select 1 from private.staff where role_id = super and status = 'active' and user_id <> old.user_id) then
      perform private.fail('last_super_admin');
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger guard_staff before update or delete on private.staff for each row execute function private.guard_staff();
create function private.guard_role() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.is_locked or (tg_op = 'UPDATE' and new.is_locked) then raise exception 'role_locked'; end if;
  return coalesce(new, old);
end $$;
create trigger guard_role before update or delete on private.roles for each row execute function private.guard_role();

revoke execute on all functions in schema private from public;
grant execute on function private.open_countries(), private.staff_id(), private.my_countries(text[]),
  private.is_super(), private.has_permission(text, char) to anon, authenticated;

-- 7. Règles de lecture : une seule règle par table et par public, avec le pays
create policy read on public.countries for select to anon, authenticated using (status <> 'closed');
drop policy read on public.cities;
create policy read on public.cities for select to anon, authenticated using (
  exists (select 1 from public.countries c where c.code = country_code));                  -- hérite de la règle des pays
drop policy read on public.markets;
create policy read on public.markets for select to anon, authenticated using (
  active and exists (select 1 from public.cities c where c.id = city_id));

drop policy public_read on public.sellers;
drop policy own_read on public.sellers;
drop policy staff_read on public.sellers;
create policy public_read on public.sellers for select to anon using (
  status = 'verified' and deleted_at is null and country_code in (select private.open_countries()));
create policy member_read on public.sellers for select to authenticated using (
  (status = 'verified' and deleted_at is null and country_code in (select private.open_countries()))
  or id = (select private.my_seller_id())
  or country_code in (select private.my_countries('vendors','validate','reports','suspend','featured')));

drop policy public_read on public.products;
drop policy own_read on public.products;
drop policy staff_read on public.products;
create policy public_read on public.products for select to anon using (
  status in ('active','sold_out') and deleted_at is null and exists (select 1 from public.sellers s where s.id = seller_id));
create policy member_read on public.products for select to authenticated using (
  (status in ('active','sold_out') and deleted_at is null and exists (
     select 1 from public.sellers s where s.id = seller_id and s.status = 'verified' and s.deleted_at is null
       and s.country_code in (select private.open_countries())))
  or seller_id = (select private.my_seller_id())
  or exists (select 1 from public.sellers s where s.id = seller_id
       and s.country_code in (select private.my_countries('vendors','reports'))));

drop policy public_read on public.reviews;
drop policy staff_read on public.reviews;
create policy public_read on public.reviews for select to anon using (
  status = 'published' and exists (select 1 from public.sellers s where s.id = seller_id));
create policy member_read on public.reviews for select to authenticated using (
  (status = 'published' and exists (select 1 from public.sellers s where s.id = seller_id))
  or exists (select 1 from public.sellers s where s.id = seller_id and s.country_code in (select private.my_countries('reports'))));

drop policy own_read on public.reports;
drop policy staff_read on public.reports;
create policy member_read on public.reports for select to authenticated using (
  reporter_id = (select auth.uid()) or country_code in (select private.my_countries('reports')));
-- Le client ne voit pas quel membre a traité son signalement
revoke select on public.reports from authenticated;
grant select (id, reporter_id, target_type, target_id, reason_id, comment, status, resolution, country_code, created_at, handled_at)
  on public.reports to authenticated;

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy own_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy own_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- L'ancien contrôle par rôle fixe n'existe plus
drop function private.is_staff(text[]);
alter table private.staff drop column role, drop column active;
