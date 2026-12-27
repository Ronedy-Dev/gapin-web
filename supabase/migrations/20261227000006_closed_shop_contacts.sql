-- Boutique fermée pour de bon : son WhatsApp, son adresse exacte et sa position sont effacés 90 jours après.
-- Plus tôt si l'ancien propriétaire efface son compte (30 jours). Jamais tant qu'un signalement reste ouvert.
-- Suspension et bannissement ne ferment pas la boutique : rien n'est effacé, la décision peut être annulée.
-- L'effacement est irréversible.

-- Une coordonnée effacée devient vide ; une boutique ouverte a toujours son numéro (create_shop l'exige)
alter table private.seller_private alter column whatsapp_enc drop not null;

-- À qui était la boutique fermée, le temps de savoir si ce compte est effacé. Sans clé étrangère : c'est son absence qui compte.
alter table private.seller_private add column former_user_id uuid;

create or replace function private.close_orphan_shop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null and old.user_id is not null then
    update public.sellers set deleted_at = coalesce(deleted_at, now()) where id = new.seller_id;
    update private.seller_private set whatsapp_hmac = null, former_user_id = old.user_id where seller_id = new.seller_id;
    update private.seller_identities set purge_after = coalesce(purge_after, current_date + 90) where seller_id = new.seller_id;
  end if;
  return new;
end $$;

create function private.erase_closed_shop_contacts() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update private.seller_private sp set whatsapp_enc = null, address_enc = null, location_enc = null, former_user_id = null
    from public.sellers s
    where s.id = sp.seller_id and s.deleted_at is not null
      and (sp.whatsapp_enc is not null or sp.address_enc is not null or sp.location_enc is not null or sp.former_user_id is not null)
      and (s.deleted_at < now() - interval '90 days'
        or (sp.former_user_id is not null and not exists (select 1 from auth.users u where u.id = sp.former_user_id)))
      and not exists (select 1 from public.reports r where r.status <> 'closed' and (
            (r.target_type = 'seller' and r.target_id = s.id)
         or (r.target_type = 'product' and r.target_id in (select id from public.products where seller_id = s.id))
         or (r.target_type = 'review' and r.target_id in (select id from public.reviews where seller_id = s.id))));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.erase_closed_shop_contacts() from public, anon, authenticated;

-- Le passage quotidien efface d'abord les comptes, puis ces coordonnées (aucun changement côté site)
create or replace function private.erase_closed_accounts() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from auth.users where id in (select id from public.profiles where deleted_at < now() - interval '30 days');
  get diagnostics n = row_count;
  perform private.erase_closed_shop_contacts();
  return n;
end $$;
