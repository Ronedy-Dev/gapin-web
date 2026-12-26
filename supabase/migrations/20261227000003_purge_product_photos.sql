-- Effacement réel des photos qui ne servent plus (« Boutique, produits, photos : vie de la boutique »).
-- Effacées : photos d'un produit supprimé ou d'une boutique supprimée définitivement (dont compte effacé),
-- et fichiers qu'aucun produit ne désigne. Gardées : boutique suspendue ou bannie, produit masqué ou retiré
-- par l'équipe (tout cela se rétablit), et tout produit ou boutique sous signalement non clos (preuve).
-- Rien avant 24 heures : un envoi en cours a son fichier avant sa ligne.

create function private.photo_is_dead(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.products p join public.sellers s on s.id = p.seller_id
    where p.id = p_product
      and (p.deleted_at < now() - interval '1 day' or s.deleted_at < now() - interval '1 day')
      and not exists (select 1 from public.reports r where r.status <> 'closed'
        and ((r.target_type = 'product' and r.target_id = p.id) or (r.target_type = 'seller' and r.target_id = s.id)))) $$;

-- Frein : si plus de la moitié du stockage (et plus de 20 fichiers) paraît orpheline, la cause est sans doute
-- une base abîmée ou mal restaurée. Aucun orphelin n'est alors effacé et le ménage le signale.
create function private.photos_to_purge() returns jsonb
language sql stable security definer set search_path = '' as $$
  with files as (select name, created_at from storage.objects where bucket_id = 'products'),
  orphans as (select name from files f where created_at < now() - interval '1 day'
    and not exists (select 1 from public.product_images i where i.storage_key = f.name)),
  brake as (select count(*) > 20 and count(*) * 2 > (select count(*) from files) as on_ from orphans),
  due as (
    select i.storage_key as key from public.product_images i where private.photo_is_dead(i.product_id)
    union
    select name from orphans where not (select on_ from brake))
  select jsonb_build_object(
    'keys', coalesce((select jsonb_agg(key) from (select key from due limit 500) d), '[]'),
    'blocked', case when (select on_ from brake) then (select count(*) from orphans) else 0 end) $$;

-- Après l'effacement des fichiers : les lignes qui les désignaient
create function private.photos_purged(p_keys text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.product_images where storage_key = any (p_keys) and private.photo_is_dead(product_id) $$;

revoke all on function private.photo_is_dead(uuid), private.photos_to_purge(), private.photos_purged(text[])
  from public, anon, authenticated;
grant execute on function private.photo_is_dead(uuid), private.photos_to_purge(), private.photos_purged(text[])
  to service_role;
create function public.photos_to_purge() returns jsonb language sql set search_path = '' as $$
  select private.photos_to_purge() $$;
create function public.photos_purged(p_keys text[]) returns void language sql set search_path = '' as $$
  select private.photos_purged(p_keys) $$;
revoke all on function public.photos_to_purge(), public.photos_purged(text[]) from public, anon, authenticated, service_role;
grant execute on function public.photos_to_purge(), public.photos_purged(text[]) to service_role;
