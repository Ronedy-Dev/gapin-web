-- Statistiques du vendeur : vues comptées par lots, et lecture de son tableau de bord.
-- Une vue n'est rattachée à personne : seuls des totaux par jour sont gardés.

-- p_ip est une empreinte calculée par le serveur. Au plus 20 produits et 20 boutiques par lot.
create function private.record_views(p_products uuid[], p_shops uuid[], p_ip text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.hit('views:' || coalesce(p_ip, '?'), case when p_ip is null then 2000 else 120 end, interval '1 hour') then
    return;
  end if;
  insert into public.product_stats_daily as d (product_id, day, views)
  select p.id, current_date, 1 from public.products p join public.sellers s on s.id = p.seller_id
   where p.id = any (p_products[1:20]) and p.status in ('active','sold_out') and p.deleted_at is null
     and s.status = 'verified' and s.deleted_at is null and s.country_code in (select private.open_countries())
   order by p.id
  on conflict (product_id, day) do update set views = d.views + 1;
  insert into public.seller_stats_daily as d (seller_id, day, shop_views)
  select s.id, current_date, 1 from public.sellers s
   where s.id = any (p_shops[1:20]) and s.status = 'verified' and s.deleted_at is null
     and s.country_code in (select private.open_countries())
   order by s.id
  on conflict (seller_id, day) do update set shop_views = d.shop_views + 1;
end $$;

-- Les favoris des clients ne sont lisibles que par eux : le vendeur n'en reçoit que le nombre.
create function private.my_shop_stats(p_days int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare sid uuid := private.my_seller_id(); since date := current_date - (least(greatest(coalesce(p_days, 7), 1), 90) - 1);
begin
  if sid is null or not private.is_active_user() then perform private.fail('not_allowed'); end if;
  return (
    with mine as (
      select p.id, p.title, p.created_at,
        coalesce((select sum(d.views) from public.product_stats_daily d where d.product_id = p.id and d.day >= since), 0) as views,
        coalesce((select sum(d.contacts) from public.product_stats_daily d where d.product_id = p.id and d.day >= since), 0) as contacts,
        (select count(*) from public.favorites f where f.product_id = p.id and f.created_at >= since) as favorites
      from public.products p where p.seller_id = sid and p.deleted_at is null
    )
    select jsonb_build_object(
      'shop_views', coalesce((select sum(shop_views) from public.seller_stats_daily where seller_id = sid and day >= since), 0),
      'contacts', coalesce((select sum(contact_clicks) from public.seller_stats_daily where seller_id = sid and day >= since), 0),
      'new_followers', coalesce((select sum(new_followers) from public.seller_stats_daily where seller_id = sid and day >= since), 0),
      'product_views', coalesce((select sum(views) from mine), 0),
      'favorites', coalesce((select sum(favorites) from mine), 0),
      'products', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'views', views,
          'contacts', contacts, 'favorites', favorites) order by views desc, contacts desc, created_at desc)
        from (select * from mine order by views desc, contacts desc, created_at desc limit 100) m), '[]'::jsonb)
    )
  );
end $$;

revoke all on function private.record_views(uuid[], uuid[], text), private.my_shop_stats(int) from public, anon, authenticated;
grant execute on function private.record_views(uuid[], uuid[], text) to service_role;
grant execute on function private.my_shop_stats(int) to authenticated;
create function public.record_views(p_products uuid[], p_shops uuid[], p_ip text) returns void
language sql set search_path = '' as $$ select private.record_views(p_products, p_shops, p_ip) $$;
create function public.my_shop_stats(p_days int) returns jsonb
language sql set search_path = '' as $$ select private.my_shop_stats(p_days) $$;
revoke all on function public.record_views(uuid[], uuid[], text), public.my_shop_stats(int) from public, anon, authenticated, service_role;
grant execute on function public.record_views(uuid[], uuid[], text) to service_role;
grant execute on function public.my_shop_stats(int) to authenticated;
