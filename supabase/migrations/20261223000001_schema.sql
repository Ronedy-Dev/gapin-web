-- Gapin : schéma sécurisé v1.1 (Supabase / PostgreSQL).
-- Principe : tout est fermé par défaut, chaque accès est ouvert explicitement.
--   public  : exposé par l'API (RLS + droits minimaux)
--   private : jamais exposé par l'API (données sensibles, fonctions privilégiées)
-- NE PAS ajouter « private » aux schémas exposés dans les réglages Data API.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
drop extension if exists pg_graphql;

-- 0. Fermeture des droits par défaut (objets actuels et futurs)
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

create schema private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;  -- aucun droit sur les tables

-- 1. Référentiels
create table public.countries (
  code           char(2) primary key,
  name           text not null,
  currency       char(3) not null default 'XAF',
  phone_prefix   text not null,
  languages      text[] not null default '{fr}',
  active         boolean not null default false,
  featured_slots smallint not null default 10 check (featured_slots between 0 and 50)
);
create table public.cities (
  id           uuid primary key default gen_random_uuid(),
  country_code char(2) not null references public.countries(code),
  name         text not null,
  unique (country_code, name)
);
create table public.markets (
  id      uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id),
  name    text not null,
  slug    text not null unique,
  lat     numeric(9,6),
  lng     numeric(9,6),
  active  boolean not null default true
);
create table public.categories (
  id        uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id),
  name      text not null,
  slug      text not null unique,
  position  int not null default 0,
  active    boolean not null default true
);
create table public.report_reasons (
  id       smallint generated always as identity primary key,
  label    text not null,
  severity smallint not null check (severity between 1 and 3)
);

-- 2. Comptes. L'identité (téléphone, e-mail, mot de passe, MFA, sessions) est dans auth.users.
create table public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  first_name       text check (length(first_name) <= 60),
  country_code     char(2) references public.countries(code),
  city_id          uuid references public.cities(id),
  language         text not null default 'fr' check (language in ('fr','en','pt')),
  status           text not null default 'active' check (status in ('active','suspended','banned')),
  terms_accepted_at timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
-- Rôles internes : hors de portée de l'utilisateur
create table private.staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('agent','moderator','admin')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Boutiques : la partie publique et la partie privée sont deux tables
create table public.sellers (
  id               uuid primary key default gen_random_uuid(),
  shop_name        text not null check (length(shop_name) between 2 and 80),
  slug             text not null unique,
  description      text check (length(description) <= 1000),
  logo_key         text,
  country_code     char(2) not null references public.countries(code),
  market_id        uuid references public.markets(id),
  stall_location   text check (length(stall_location) <= 200),
  opening_hours    jsonb check (pg_column_size(opening_hours) <= 2000),
  main_category_id uuid references public.categories(id),
  status           text not null default 'draft'
                   check (status in ('draft','pending','verified','rejected','suspended','banned')),
  rating_avg       numeric(2,1) not null default 0,
  rating_count     int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index sellers_market_status on public.sellers (market_id, status);
create index sellers_country_status on public.sellers (country_code, status);

create table private.seller_private (
  seller_id        uuid primary key references public.sellers(id),
  user_id          uuid unique references auth.users(id) on delete set null,
  -- Chiffrés par le serveur (AES-256-GCM, voir server/crypto.ts) : la base ne voit jamais le clair
  whatsapp_enc     bytea not null check (octet_length(whatsapp_enc) between 30 and 200),
  address_enc      bytea check (octet_length(address_enc) <= 1000),
  location_enc     bytea check (octet_length(location_enc) <= 200),   -- position GPS
  rejection_reason text,
  verified_at      timestamptz,
  verified_by      uuid references auth.users(id) on delete set null,
  onboarded_by     uuid references auth.users(id) on delete set null
);

create table private.seller_identities (
  id             uuid primary key default gen_random_uuid(),
  seller_id      uuid not null references public.sellers(id),
  id_type        text not null check (id_type in ('cni','passport','residence_permit','driving_licence')),
  id_number_enc  bytea not null,   -- AES-256-GCM, chiffré par le SERVEUR (jamais par l'appli)
  id_number_hmac bytea not null,
  id_expiry      date,
  front_key      text not null,
  back_key       text,
  selfie_key     text not null,
  key_version    smallint not null,
  submitted_at   timestamptz not null default now(),
  reviewed_at    timestamptz,
  reviewed_by    uuid references auth.users(id) on delete set null,
  decision       text check (decision in ('approved','rejected','resubmit')),
  purge_after    date
);
create unique index one_active_identity on private.seller_identities (id_number_hmac)
  where decision is null or decision = 'approved';
create unique index one_pending_identity on private.seller_identities (seller_id) where decision is null;
create index seller_identities_seller on private.seller_identities (seller_id, submitted_at desc);

-- 4. Catalogue
create table public.products (
  id               uuid primary key default gen_random_uuid(),
  seller_id        uuid not null references public.sellers(id),
  category_id      uuid not null references public.categories(id),
  title            text not null check (length(title) between 2 and 120),
  description      text check (length(description) <= 2000),
  price            int check (price >= 0),
  price_negotiable boolean not null default false,
  currency         char(3) not null default 'XAF',
  condition        text not null default 'new' check (condition in ('new','used')),
  sizes            text[] not null default '{}' check (cardinality(sizes) <= 30),
  colors           text[] not null default '{}' check (cardinality(colors) <= 30),
  status           text not null default 'active' check (status in ('active','hidden','sold_out','removed')),
  rating_avg       numeric(2,1) not null default 0,
  rating_count     int not null default 0,
  search           tsvector,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index products_search on public.products using gin (search);
create index products_title_trgm on public.products using gin (title extensions.gin_trgm_ops);
create index products_list on public.products (category_id, status, created_at desc);
create index products_seller on public.products (seller_id, status);

create table public.product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products(id) on delete cascade,
  storage_key text not null unique,
  position    smallint not null check (position between 0 and 4),
  width       int,
  height      int,
  unique (product_id, position)
);

-- 5. Mise en relation
create table public.contacts (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid references public.profiles(id) on delete set null,
  seller_id  uuid not null references public.sellers(id),
  product_id uuid references public.products(id) on delete set null,
  channel    text not null default 'whatsapp',
  created_at timestamptz not null default now()
);
create index contacts_seller_date on public.contacts (seller_id, created_at desc);
create index contacts_client_date on public.contacts (client_id, created_at desc);

create table public.favorites (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create table public.follows (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  seller_id  uuid not null references public.sellers(id),
  created_at timestamptz not null default now(),
  primary key (user_id, seller_id)
);

create table public.reviews (
  id           uuid primary key default gen_random_uuid(),
  seller_id    uuid not null references public.sellers(id),
  product_id   uuid not null references public.products(id),
  rating       smallint not null check (rating between 1 and 5),
  comment      text check (length(comment) <= 1000),
  seller_reply text check (length(seller_reply) <= 1000),
  status       text not null default 'published' check (status in ('published','hidden')),
  created_at   timestamptz not null default now()
);
create index reviews_product on public.reviews (product_id, created_at desc);
create index reviews_seller on public.reviews (seller_id, created_at desc);
-- Auteur d'un avis : jamais public
create table private.review_authors (
  review_id  uuid primary key references public.reviews(id) on delete cascade,
  client_id  uuid references public.profiles(id) on delete set null,
  contact_id uuid not null unique references public.contacts(id),
  product_id uuid not null references public.products(id),
  unique (client_id, product_id)   -- un seul avis par client et par produit
);

create table public.featured_sellers (
  id           uuid primary key default gen_random_uuid(),
  country_code char(2) not null references public.countries(code),
  seller_id    uuid not null references public.sellers(id),
  position     smallint not null check (position >= 1),
  source       text not null check (source in ('admin','paid')),
  status       text not null default 'scheduled' check (status in ('waiting','scheduled','active','ended')),
  starts_at    timestamptz,
  ends_at      timestamptz,
  views        int not null default 0,
  clicks       int not null default 0,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create unique index one_featured_slot on public.featured_sellers (country_code, position) where status = 'active';
create unique index one_featured_seller on public.featured_sellers (seller_id) where status = 'active';

-- 6. Confiance, modération, journal
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('product','seller','review')),
  target_id   uuid not null,
  reason_id   smallint not null references public.report_reasons(id),
  comment     text check (length(comment) <= 1000),
  status      text not null default 'open' check (status in ('open','in_review','closed')),
  resolution  text,
  handled_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  handled_at  timestamptz,
  unique (reporter_id, target_type, target_id)
);
create index reports_queue on public.reports (status, created_at);
create index reports_target on public.reports (target_type, target_id);

create table private.moderation_actions (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid not null,
  target_type text not null,
  target_id   uuid not null,
  action      text not null check (action in ('approve','reject','warn','hide','suspend','ban','restore')),
  reason      text,
  report_id   uuid references public.reports(id),
  created_at  timestamptz not null default now()
);
create table private.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  entity_type text not null,
  entity_id   uuid,
  ip          inet,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create table private.blacklist (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('phone','id_number','email')),
  value_hmac bytea not null unique,
  reason     text not null,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

-- 7. Statistiques
create table private.search_queries (
  id            bigint generated always as identity primary key,
  user_id       uuid references public.profiles(id) on delete set null,
  query         text not null check (length(query) <= 120),
  results_count int not null,
  city_id       uuid references public.cities(id),
  created_at    timestamptz not null default now()
);
create table public.seller_stats_daily (
  seller_id      uuid not null references public.sellers(id),
  day            date not null,
  shop_views     int not null default 0,
  contact_clicks int not null default 0,
  new_followers  int not null default 0,
  primary key (seller_id, day)
);
create table public.product_stats_daily (
  product_id uuid not null references public.products(id) on delete cascade,
  day        date not null,
  views      int not null default 0,
  contacts   int not null default 0,
  primary key (product_id, day)
);

-- 8. Phase 2 (monétisation) : créées fermées, à ouvrir après conception du paiement
create table private.plans (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null,
  price int not null check (price >= 0), period_days smallint not null default 30,
  max_products int, features jsonb not null default '{}', active boolean not null default true
);
create table private.subscriptions (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.sellers(id),
  plan_id uuid not null references private.plans(id),
  status text not null check (status in ('pending','active','expired','cancelled')),
  starts_at timestamptz not null, ends_at timestamptz not null check (ends_at > starts_at),
  created_at timestamptz not null default now()
);
create unique index one_active_sub on private.subscriptions (seller_id) where status = 'active';
create table private.boosts (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.sellers(id),
  product_id uuid references public.products(id), category_id uuid references public.categories(id),
  market_id uuid references public.markets(id), price int not null check (price >= 0),
  starts_at timestamptz not null, ends_at timestamptz not null check (ends_at > starts_at),
  status text not null check (status in ('pending','active','ended','cancelled'))
);
create table private.payments (
  id uuid primary key default gen_random_uuid(), payer_id uuid references public.profiles(id) on delete set null,
  purpose text not null check (purpose in ('subscription','boost','escrow')), reference_id uuid not null,
  amount int not null check (amount > 0), currency char(3) not null default 'XAF',
  provider text not null check (provider in ('airtel_money','moov_money')),
  provider_ref text unique, status text not null check (status in ('initiated','succeeded','failed','refunded')),
  created_at timestamptz not null default now(), paid_at timestamptz
);
create table private.escrow_transactions (
  id uuid primary key default gen_random_uuid(), client_id uuid references public.profiles(id) on delete set null,
  seller_id uuid not null references public.sellers(id), product_id uuid references public.products(id),
  amount int not null check (amount > 0), commission int not null check (commission >= 0 and commission <= amount),
  status text not null check (status in ('pending','held','released','refunded','disputed')),
  created_at timestamptz not null default now(), released_at timestamptz
);

-- RLS sur TOUTES les tables (private inclus : défense en profondeur)
do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_tables where schemaname in ('public','private') loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
    execute format('revoke all on %I.%I from public, anon, authenticated', t.schemaname, t.tablename);
  end loop;
end $$;
