-- Fonctions réservées au SERVEUR (service_role). Le schéma private n'est pas exposé : voici le seul accès.

create function private.submit_identity(p_user uuid, p_seller uuid, p_type text, p_number_enc bytea,
  p_number_hmac bytea, p_expiry date, p_front text, p_back text, p_selfie text, p_key_version int) returns void
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  select s.status into st from public.sellers s join private.seller_private sp on sp.seller_id = s.id
   where s.id = p_seller and sp.user_id = p_user and s.deleted_at is null for update of s;
  if st is null or st not in ('draft','rejected','pending') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_expiry is not null and p_expiry < current_date then raise exception 'expired_document'; end if;
  if exists (select 1 from private.blacklist where kind = 'id_number' and value_hmac = p_number_hmac) then
    raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into private.seller_identities (seller_id, id_type, id_number_enc, id_number_hmac, id_expiry,
      front_key, back_key, selfie_key, key_version)
    values (p_seller, p_type, p_number_enc, p_number_hmac, p_expiry, p_front, p_back, p_selfie, p_key_version);
  update public.sellers set status = 'pending', updated_at = now() where id = p_seller;
  insert into private.audit_logs (actor_id, action, entity_type, entity_id)
    values (p_user, 'identity.submit', 'seller', p_seller);
end $$;

create function private.identities_to_purge()
returns table (id uuid, front_key text, back_key text, selfie_key text)
language sql stable security definer set search_path = '' as $$
  select id, front_key, back_key, selfie_key from private.seller_identities
  where purge_after <= current_date order by purge_after limit 100;
$$;
-- À appeler APRÈS la suppression des fichiers
create function private.identity_purged(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from private.seller_identities where id = p_id and purge_after <= current_date;
$$;

-- Le journal reste non modifiable ; seules les lignes de plus de 12 mois peuvent être purgées
create or replace function private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and tg_table_name = 'audit_logs' and old.created_at < now() - interval '12 months' then
    return old;
  end if;
  raise exception 'append_only';
end $$;
create function private.purge_old_logs() returns void
language sql security definer set search_path = '' as $$
  delete from private.audit_logs where created_at < now() - interval '12 months';
  delete from private.search_queries where created_at < now() - interval '12 months';
$$;

create function public.submit_identity(p_user uuid, p_seller uuid, p_type text, p_number_enc bytea,
  p_number_hmac bytea, p_expiry date, p_front text, p_back text, p_selfie text, p_key_version int) returns void
language sql set search_path = '' as $$
  select private.submit_identity(p_user, p_seller, p_type, p_number_enc, p_number_hmac, p_expiry,
    p_front, p_back, p_selfie, p_key_version) $$;
create function public.identities_to_purge() returns table (id uuid, front_key text, back_key text, selfie_key text)
language sql set search_path = '' as $$ select * from private.identities_to_purge() $$;
create function public.identity_purged(p_id uuid) returns void
language sql set search_path = '' as $$ select private.identity_purged(p_id) $$;
create function public.purge_old_logs() returns void
language sql set search_path = '' as $$ select private.purge_old_logs() $$;

do $$
declare f text;
begin
  foreach f in array array['submit_identity(uuid,uuid,text,bytea,bytea,date,text,text,text,int)',
    'identities_to_purge()','identity_purged(uuid)','purge_old_logs()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('revoke all on function private.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
    execute format('grant execute on function private.%s to service_role', f);
  end loop;
end $$;
