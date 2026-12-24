-- Gapin, lot 2 : ce qu'il faut à l'espace client (web, Android et iOS).

-- 1. État du produit : les trois choix des maquettes (« Neuf », « très bon état », « bon état »)
alter table public.products drop constraint products_condition_check;
alter table public.products add constraint products_condition_check
  check (condition in ('new', 'used', 'used_very_good', 'used_good'));
update public.report_reasons set label = 'Comportement du vendeur' where label = 'Comportement';

-- Adresse lisible de la boutique : /b/chez-tantine-wax-3f9a1c. Elle ne change pas si le nom change : les liens partagés restent bons.
create function private.shop_slug() returns trigger language plpgsql set search_path = '' as $$
begin
  new.slug := concat_ws('-', nullif(btrim(left(regexp_replace(lower(extensions.unaccent(new.shop_name)), '[^a-z0-9]+', '-', 'g'), 50), '-'), ''),
    left(replace(new.id::text, '-', ''), 6));
  return new;
end $$;
revoke all on function private.shop_slug() from public;
create trigger shop_slug before insert on public.sellers for each row execute function private.shop_slug();

-- 2. Recherche : total et marchés concernés, avec les mêmes règles que search_products
create function public.search_summary(p_country char(2), p_query text default null, p_category uuid default null)
returns table (slug text, name text, products int)
language sql stable security invoker set search_path = '' as $$
  with q as (select nullif(lower(btrim(left(p_query, 80))), '') as t)
  select m.slug, m.name, count(*)::int
  from public.products p join public.sellers s on s.id = p.seller_id
    left join public.markets m on m.id = s.market_id cross join q
  where s.country_code = p_country and s.status = 'verified' and s.deleted_at is null
    and p.status in ('active','sold_out') and p.deleted_at is null
    and (p_category is null or p.category_id = p_category)
    and (q.t is null or p.search @@ websearch_to_tsquery('french', extensions.unaccent(q.t))
      or extensions.word_similarity(extensions.unaccent(q.t), lower(extensions.unaccent(p.title))) > 0.45)
  group by m.slug, m.name order by 3 desc, 2
$$;
-- Marchés du pays et nombre de vendeurs visibles
create function public.market_list(p_country char(2))
returns table (id uuid, slug text, name text, city text, sellers int)
language sql stable security invoker set search_path = '' as $$
  select m.id, m.slug, m.name, c.name,
    (select count(*)::int from public.sellers s where s.market_id = m.id and s.status = 'verified' and s.deleted_at is null)
  from public.markets m join public.cities c on c.id = m.city_id
  where c.country_code = p_country and m.active order by 5 desc, 3
$$;

-- 3. Compte : ce que chaque page doit savoir, en un seul appel
create function private.my_session() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.first_name, 'country', p.country_code, 'has_profile', p.id is not null,
    'login', coalesce('+' || nullif(u.phone, ''), u.email),
    'shop', (select jsonb_build_object('name', s.shop_name, 'slug', s.slug, 'status', s.status)
      from private.seller_private sp join public.sellers s on s.id = sp.seller_id where sp.user_id = u.id and s.deleted_at is null),
    'favorites', (select coalesce(jsonb_agg(f.product_id), '[]') from public.favorites f where f.user_id = u.id),
    'follows', (select coalesce(jsonb_agg(f.seller_id), '[]') from public.follows f where f.user_id = u.id))
  from auth.users u left join public.profiles p on p.id = u.id and p.deleted_at is null
  where u.id = (select auth.uid())
$$;
-- Contacts et avis : le client ne lit jamais directement qui a écrit quel avis
create function private.my_contacts()
returns table (product_id uuid, title text, shop_name text, shop_slug text, contacted_at timestamptz,
  visible boolean, can_rate boolean, rating int, comment text)
language sql stable security definer set search_path = '' as $$
  select x.product_id, p.title, s.shop_name, s.slug, x.last_at,
    p.status in ('active','sold_out') and p.deleted_at is null and s.status = 'verified' and s.deleted_at is null,
    r.id is null and x.first_at < now() - interval '24 hours', r.rating::int, r.comment
  from (select c.product_id, min(c.created_at) first_at, max(c.created_at) last_at from public.contacts c
      where c.client_id = (select auth.uid()) and c.product_id is not null group by c.product_id) x
    join public.products p on p.id = x.product_id join public.sellers s on s.id = p.seller_id
    left join private.review_authors a on a.client_id = (select auth.uid()) and a.product_id = x.product_id
    left join public.reviews r on r.id = a.review_id
  order by x.last_at desc limit 200
$$;

-- 4. Droit d'accès et d'effacement
create function private.export_my_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then perform private.fail('not_allowed'); end if;
  if not private.hit('export:' || uid, 5, interval '1 day') then perform private.fail('rate_limited'); end if;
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
      from public.notifications n where n.user_id = uid));
end $$;
-- Le compte est fermé tout de suite et effacé après 30 jours. Se reconnecter avant l'annule.
create function private.close_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if exists (select 1 from private.seller_private sp join public.sellers s on s.id = sp.seller_id
      where sp.user_id = uid and s.deleted_at is null) then perform private.fail('shop_open'); end if;
  if exists (select 1 from private.staff where user_id = uid) then perform private.fail('not_allowed'); end if;
  update public.profiles set deleted_at = now() where id = uid and deleted_at is null and status = 'active';
  if not found then perform private.fail('not_allowed'); end if;
  delete from auth.sessions where user_id = uid;
end $$;
create function private.reopen_my_account() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set deleted_at = null where id = (select auth.uid()) and status = 'active'
    and deleted_at > now() - interval '30 days';
  return found;
end $$;
create function private.erase_closed_accounts() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from auth.users where id in (select id from public.profiles where deleted_at < now() - interval '30 days');
  get diagnostics n = row_count;
  return n;
end $$;

-- 5. Portes d'entrée
create function public.my_session() returns jsonb language sql set search_path = '' as $$ select private.my_session() $$;
create function public.my_contacts() returns table (product_id uuid, title text, shop_name text, shop_slug text, contacted_at timestamptz,
  visible boolean, can_rate boolean, rating int, comment text) language sql set search_path = '' as $$ select * from private.my_contacts() $$;
create function public.export_my_data() returns jsonb language sql set search_path = '' as $$ select private.export_my_data() $$;
create function public.close_my_account() returns void language sql set search_path = '' as $$ select private.close_my_account() $$;
create function public.reopen_my_account() returns boolean language sql set search_path = '' as $$ select private.reopen_my_account() $$;
create function public.erase_closed_accounts() returns int language sql set search_path = '' as $$ select private.erase_closed_accounts() $$;
do $$ declare f record; who text; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public','private') and p.proname in ('search_summary','market_list','my_session','my_contacts','export_my_data',
        'close_my_account','reopen_my_account','erase_closed_accounts') loop
    who := case when f.proname in ('search_summary','market_list') then 'anon, authenticated'
                when f.proname = 'erase_closed_accounts' then 'service_role' else 'authenticated' end;
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    execute format('grant execute on function %s to %s', f.sig, who);
  end loop;
end $$;
