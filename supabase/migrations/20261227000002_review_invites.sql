-- Invitation à noter (cahier : 24 à 72 h après le contact) et notifications non lues pour l'en-tête.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('follower','review','verification','moderation','featured','message','review_invite'));
alter table public.contacts add column invited_at timestamptz;

-- Une seule invitation par client et par produit (comme l'avis), sans SMS ni e-mail : une notification.
-- Trois au plus par passage et par client ; le reste attend le passage suivant, tant qu'il a moins de 72 h.
create function private.invite_reviews() returns int
language plpgsql security definer set search_path = '' as $$
declare i record; n int := 0;
begin
  for i in
    select * from (
      select d.client_id, d.product_id, p.title, s.shop_name,
        row_number() over (partition by d.client_id order by d.first_at) rank
      from (select c.client_id, c.product_id, min(c.created_at) first_at from public.contacts c
          where c.client_id is not null and c.product_id is not null
          group by c.client_id, c.product_id
          having bool_and(c.invited_at is null)
            and min(c.created_at) <= now() - interval '24 hours' and min(c.created_at) > now() - interval '72 hours') d
        join public.products p on p.id = d.product_id and p.status in ('active','sold_out') and p.deleted_at is null
        join public.sellers s on s.id = p.seller_id and s.status = 'verified' and s.deleted_at is null
        join public.profiles u on u.id = d.client_id and u.status = 'active' and u.deleted_at is null
      where not exists (select 1 from private.review_authors a where a.client_id = d.client_id and a.product_id = d.product_id)
        and not exists (select 1 from private.seller_private sp where sp.seller_id = s.id and sp.user_id = d.client_id)
    ) due where rank <= 3
  loop
    -- La marque d'abord : deux passages simultanés ne préviennent pas deux fois
    update public.contacts set invited_at = now()
      where client_id = i.client_id and product_id = i.product_id and invited_at is null;
    if found then
      perform private.notify(i.client_id, 'review_invite', 'Donnez votre avis',
        format('Vous avez contacté %s pour « %s ». Notez l’article de 1 à 5.', i.shop_name, i.title),
        '/mon-espace?rubrique=contacts');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
create function public.invite_reviews() returns int language sql set search_path = '' as $$ select private.invite_reviews() $$;
revoke all on function private.invite_reviews(), public.invite_reviews() from public, anon, authenticated;
grant execute on function private.invite_reviews(), public.invite_reviews() to service_role;

-- Ce que chaque page doit savoir : les non lues de chaque espace en plus, sans appel supplémentaire
create or replace function private.my_session() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.first_name, 'country', p.country_code, 'has_profile', p.id is not null,
    'login', coalesce('+' || nullif(u.phone, ''), u.email),
    'shop', (select jsonb_build_object('name', s.shop_name, 'slug', s.slug, 'status', s.status)
      from private.seller_private sp join public.sellers s on s.id = sp.seller_id where sp.user_id = u.id and s.deleted_at is null),
    'favorites', (select coalesce(jsonb_agg(f.product_id), '[]') from public.favorites f where f.user_id = u.id),
    'follows', (select coalesce(jsonb_agg(f.seller_id), '[]') from public.follows f where f.user_id = u.id),
    'unread', (select jsonb_build_object(
        'client', count(*) filter (where n.kind not in ('follower','review','verification','moderation','featured')),
        'seller', count(*) filter (where n.kind in ('follower','review','verification','moderation','featured','message')))
      from public.notifications n where n.user_id = u.id and n.read_at is null),
    'to_accept', to_jsonb(array_remove(array[
      case when p.id is not null and p.terms_version is distinct from private.current_version('terms') then 'terms' end,
      case when p.id is not null and not private.has_consent(u.id, 'seller_rules') and exists (select 1
        from private.seller_private sp join public.sellers s on s.id = sp.seller_id
        where sp.user_id = u.id and s.deleted_at is null) then 'seller_rules' end], null)))
  from auth.users u left join public.profiles p on p.id = u.id and p.deleted_at is null
  where u.id = (select auth.uid())
$$;
