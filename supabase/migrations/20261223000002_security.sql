-- Gapin : fonctions, déclencheurs, droits et politiques RLS.
-- Toute fonction « security definer » est dans private, avec search_path vide.

-- A. Aides d'autorisation --------------------------------------------------
create function private.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
     and exists (select 1 from public.profiles p join auth.users u on u.id = p.id
                 where p.id = (select auth.uid()) and p.status = 'active' and p.deleted_at is null
                   and (u.phone_confirmed_at is not null or u.email_confirmed_at is not null));
$$;
-- Boutique de l'utilisateur, seulement s'il n'est ni suspendu ni banni
create function private.my_seller_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from private.seller_private sp join public.sellers s on s.id = sp.seller_id
  where sp.user_id = (select auth.uid()) and s.deleted_at is null
    and s.status not in ('suspended','banned') and private.is_active_user();
$$;
-- Rôle interne : exige la double authentification (aal2)
create function private.is_staff(variadic roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()->>'aal'), '') = 'aal2'
     and exists (select 1 from private.staff st
                 where st.user_id = (select auth.uid()) and st.active and st.role = any(roles));
$$;

-- B. Intégrité -------------------------------------------------------------
create function private.products_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_op = 'INSERT' then
    perform 1 from public.sellers where id = new.seller_id for update;   -- évite la course au quota
    select count(*) into n from public.products where seller_id = new.seller_id and deleted_at is null;
    if n >= 30 then raise exception 'quota_products' using errcode = 'P0001'; end if;
  end if;
  new.updated_at := now();
  new.search := to_tsvector('french', extensions.unaccent(new.title || ' ' || coalesce(new.description,'')));
  return new;
end $$;
create trigger products_before_write before insert or update on public.products
  for each row execute function private.products_before_write();

create function private.refresh_ratings() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p uuid := coalesce(new.product_id, old.product_id); s uuid := coalesce(new.seller_id, old.seller_id);
begin
  update public.products set (rating_avg, rating_count) =
    (select coalesce(round(avg(rating),1),0), count(*) from public.reviews where product_id = p and status = 'published')
    where id = p;
  update public.sellers set (rating_avg, rating_count) =
    (select coalesce(round(avg(rating),1),0), count(*) from public.reviews where seller_id = s and status = 'published')
    where id = s;
  return null;
end $$;
create trigger reviews_ratings after insert or update or delete on public.reviews
  for each row execute function private.refresh_ratings();

create function private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'append_only'; end $$;
create trigger audit_logs_immutable before update or delete on private.audit_logs
  for each row execute function private.forbid_change();
create trigger moderation_immutable before update or delete on private.moderation_actions
  for each row execute function private.forbid_change();

-- C. Actions sensibles (seul chemin d'écriture) ----------------------------
create function private.contact_seller(p_seller uuid, p_product uuid)
returns table (whatsapp_enc bytea, product_title text, price int, currency char(3))
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := (select auth.uid()); v_title text; v_price int; v_cur char(3); v_num bytea;
begin
  if not private.is_active_user() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('contact:' || uid::text, 0));
  select sp.whatsapp_enc into v_num from private.seller_private sp join public.sellers s on s.id = sp.seller_id
   where s.id = p_seller and s.status = 'verified' and s.deleted_at is null;
  if v_num is null then raise exception 'not_found'; end if;
  if p_product is not null then
    select p.title, p.price, p.currency into v_title, v_price, v_cur from public.products p
     where p.id = p_product and p.seller_id = p_seller and p.status = 'active' and p.deleted_at is null;
    if v_title is null then raise exception 'not_found'; end if;
  end if;
  -- Anti-aspiration des numéros : 20 boutiques différentes et 60 contacts par 24 h
  if (select count(distinct c.seller_id) from public.contacts c
       where c.client_id = uid and c.created_at > now() - interval '24 hours' and c.seller_id <> p_seller) >= 20
     or (select count(*) from public.contacts c where c.client_id = uid and c.created_at > now() - interval '24 hours') >= 60
  then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.contacts c where c.client_id = uid and c.seller_id = p_seller
                 and c.product_id is not distinct from p_product and c.created_at > now() - interval '10 minutes') then
    insert into public.contacts (client_id, seller_id, product_id) values (uid, p_seller, p_product);
  end if;
  return query select v_num, v_title, v_price, v_cur;
end $$;

create function private.create_review(p_product uuid, p_rating int, p_comment text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); c public.contacts; rid uuid;
begin
  if not private.is_active_user() then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into c from public.contacts where client_id = uid and product_id = p_product
    and created_at < now() - interval '24 hours' order by created_at limit 1;
  if c.id is null then raise exception 'no_eligible_contact'; end if;
  if exists (select 1 from private.seller_private where seller_id = c.seller_id and user_id = uid) then
    raise exception 'own_shop'; end if;
  insert into public.reviews (seller_id, product_id, rating, comment)
    values (c.seller_id, p_product, p_rating, p_comment) returning id into rid;
  insert into private.review_authors values (rid, uid, c.id, p_product);
  return rid;
end $$;

create function private.reply_review(p_review uuid, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reviews set seller_reply = p_reply
   where id = p_review and seller_reply is null and seller_id = private.my_seller_id();
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end $$;

create function private.create_report(p_type text, p_target uuid, p_reason smallint, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if not private.is_active_user() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('report:' || uid::text, 0));
  if (select count(*) from public.reports where reporter_id = uid and created_at > now() - interval '24 hours') >= 10
  then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  if not ((p_type = 'product' and exists (select 1 from public.products where id = p_target))
       or (p_type = 'seller'  and exists (select 1 from public.sellers  where id = p_target))
       or (p_type = 'review'  and exists (select 1 from public.reviews  where id = p_target)))
  then raise exception 'not_found'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason_id, comment)
    values (uid, p_type, p_target, p_reason, p_comment);
end $$;

create function private.create_shop(p_id uuid, p_user uuid, p_name text, p_country char(2), p_market uuid,
  p_stall text, p_whatsapp bytea, p_category uuid, p_onboarded_by uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid := p_id;   -- choisi par le serveur : le chiffré est lié à cette boutique
begin
  if p_market is not null and not exists (select 1 from public.markets m join public.cities c on c.id = m.city_id
       where m.id = p_market and m.active and c.country_code = p_country) then
    raise exception 'bad_market'; end if;
  insert into public.sellers (id, shop_name, slug, country_code, market_id, stall_location, main_category_id)
    values (sid, p_name, 'b-' || replace(sid::text,'-',''), p_country, p_market, p_stall, p_category);
  insert into private.seller_private (seller_id, user_id, whatsapp_enc, onboarded_by)
    values (sid, p_user, p_whatsapp, p_onboarded_by);
  return sid;
end $$;
create function private.create_my_shop(p_id uuid, p_name text, p_country char(2), p_market uuid,
  p_stall text, p_whatsapp bytea, p_category uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  -- Un vendeur doit avoir un TÉLÉPHONE vérifié (l'e-mail ne suffit pas)
  if not private.is_active_user() then raise exception 'profile_required' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = (select auth.uid()) and phone_confirmed_at is not null)
  then raise exception 'phone_required' using errcode = '42501'; end if;
  return private.create_shop(p_id, (select auth.uid()), p_name, p_country, p_market, p_stall, p_whatsapp, p_category, null);
end $$;

-- Nom, marché ou WhatsApp : tout changement retire la boutique jusqu'à revérification
create function private.change_shop_identity(p_name text, p_market uuid, p_whatsapp bytea) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid := private.my_seller_id();
begin
  if sid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_market is not null and not exists (select 1 from public.markets m join public.cities c on c.id = m.city_id
       join public.sellers s on s.country_code = c.country_code where m.id = p_market and s.id = sid) then
    raise exception 'bad_market'; end if;
  update public.sellers set shop_name = coalesce(p_name, shop_name), market_id = coalesce(p_market, market_id),
     status = case when status = 'draft' then 'draft' else 'pending' end, updated_at = now() where id = sid;
  update private.seller_private set whatsapp_enc = coalesce(p_whatsapp, whatsapp_enc), verified_at = null
     where seller_id = sid;
  insert into private.audit_logs (actor_id, action, entity_type, entity_id)
    values ((select auth.uid()), 'seller.identity_change', 'seller', sid);
end $$;

-- Ouverture d'une pièce : modérateur + aal2, journal écrit dans la même transaction
create function private.open_identity(p_seller uuid)
returns setof private.seller_identities
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('moderator','admin') then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into private.audit_logs (actor_id, action, entity_type, entity_id)
    values ((select auth.uid()), 'identity.view', 'seller', p_seller);
  return query select * from private.seller_identities where seller_id = p_seller order by submitted_at desc limit 1;
end $$;

create function private.decide_seller(p_seller uuid, p_decision text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if not private.is_staff('moderator','admin') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_decision not in ('approved','rejected','resubmit','suspended','banned') then raise exception 'bad_decision'; end if;
  if exists (select 1 from private.seller_private where seller_id = p_seller and user_id = uid) then
    raise exception 'own_shop'; end if;
  if p_decision = 'approved' and not exists (select 1 from private.seller_identities
       where seller_id = p_seller and (decision is null or decision = 'approved')) then
    raise exception 'identity_required'; end if;
  if p_decision in ('approved','rejected','resubmit') then
    update private.seller_identities set decision = p_decision, reviewed_by = uid, reviewed_at = now(),
      purge_after = case when p_decision = 'approved' then null else current_date + 30 end
      where seller_id = p_seller and decision is null;
  end if;
  update public.sellers set updated_at = now(), status = case p_decision
      when 'approved' then 'verified' when 'rejected' then 'rejected' when 'resubmit' then 'draft'
      else p_decision end
    where id = p_seller;
  if not found then raise exception 'not_found'; end if;
  -- Bannissement : la pièce ne pourra plus servir à ouvrir une autre boutique
  if p_decision = 'banned' then
    insert into private.blacklist (kind, value_hmac, reason, created_by)
      select 'id_number', id_number_hmac, coalesce(p_reason, 'boutique bannie'), uid
        from private.seller_identities where seller_id = p_seller
      on conflict (value_hmac) do nothing;
    update private.seller_identities set decision = 'rejected', reviewed_by = uid, reviewed_at = now(),
      purge_after = current_date + 30 where seller_id = p_seller and decision is null;
  end if;
  update private.seller_private set rejection_reason = p_reason,
    verified_at = case when p_decision = 'approved' then now() end, verified_by = uid where seller_id = p_seller;
  insert into private.moderation_actions (actor_id, target_type, target_id, action, reason)
    values (uid, 'seller', p_seller, case p_decision when 'approved' then 'approve' when 'suspended' then 'suspend'
            when 'banned' then 'ban' else 'reject' end, p_reason);
end $$;

create function private.moderate_product(p_product uuid, p_remove boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('moderator','admin') then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.products set status = case when p_remove then 'removed' else 'active' end where id = p_product;
  if not found then raise exception 'not_found'; end if;
  insert into private.moderation_actions (actor_id, target_type, target_id, action, reason)
    values ((select auth.uid()), 'product', p_product, case when p_remove then 'hide' else 'restore' end, p_reason);
end $$;

create function private.my_shop()
returns table (seller_id uuid, status text, whatsapp_enc bytea, rejection_reason text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.status, sp.whatsapp_enc, sp.rejection_reason
  from private.seller_private sp join public.sellers s on s.id = sp.seller_id
  where sp.user_id = (select auth.uid());
$$;

-- D. Points d'entrée de l'API (security invoker) ---------------------------
create function public.contact_seller(p_seller uuid, p_product uuid default null)
returns table (whatsapp_enc bytea, product_title text, price int, currency char(3))
language sql set search_path = '' as $$ select * from private.contact_seller(p_seller, p_product) $$;
create function public.create_review(p_product uuid, p_rating int, p_comment text default null) returns uuid
language sql set search_path = '' as $$ select private.create_review(p_product, p_rating, p_comment) $$;
create function public.reply_review(p_review uuid, p_reply text) returns void
language sql set search_path = '' as $$ select private.reply_review(p_review, p_reply) $$;
create function public.create_report(p_type text, p_target uuid, p_reason smallint, p_comment text default null) returns void
language sql set search_path = '' as $$ select private.create_report(p_type, p_target, p_reason, p_comment) $$;
create function public.create_my_shop(p_id uuid, p_name text, p_country char(2), p_market uuid, p_stall text, p_whatsapp bytea, p_category uuid) returns uuid
language sql set search_path = '' as $$ select private.create_my_shop(p_id, p_name, p_country, p_market, p_stall, p_whatsapp, p_category) $$;
create function public.change_shop_identity(p_name text default null, p_market uuid default null, p_whatsapp bytea default null) returns void
language sql set search_path = '' as $$ select private.change_shop_identity(p_name, p_market, p_whatsapp) $$;
create function public.my_shop() returns table (seller_id uuid, status text, whatsapp_enc bytea, rejection_reason text)
language sql set search_path = '' as $$ select * from private.my_shop() $$;
create function public.open_identity(p_seller uuid) returns setof private.seller_identities
language sql set search_path = '' as $$ select * from private.open_identity(p_seller) $$;
create function public.decide_seller(p_seller uuid, p_decision text, p_reason text default null) returns void
language sql set search_path = '' as $$ select private.decide_seller(p_seller, p_decision, p_reason) $$;
create function public.moderate_product(p_product uuid, p_remove boolean, p_reason text) returns void
language sql set search_path = '' as $$ select private.moderate_product(p_product, p_remove, p_reason) $$;

-- E. Droits d'exécution : tout fermer, puis ouvrir au cas par cas ----------
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function private.is_active_user(), private.my_seller_id(), private.is_staff(text[])
  to anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['contact_seller(uuid,uuid)','create_review(uuid,int,text)','reply_review(uuid,text)',
    'create_report(text,uuid,smallint,text)','create_my_shop(uuid,text,character,uuid,text,bytea,uuid)',
    'change_shop_identity(text,uuid,bytea)','my_shop()','open_identity(uuid)',
    'decide_seller(uuid,text,text)','moderate_product(uuid,boolean,text)'] loop
    execute format('grant execute on function public.%s to authenticated', f);
    execute format('grant execute on function private.%s to authenticated', f);
  end loop;
end $$;
grant execute on function private.create_shop(uuid,uuid,text,character,uuid,text,bytea,uuid,uuid) to service_role;

-- F. Droits sur les tables (moindre privilège) -----------------------------
grant select on public.countries, public.cities, public.markets, public.categories, public.report_reasons,
  public.sellers, public.products, public.product_images, public.reviews to anon, authenticated;
grant select (id, country_code, seller_id, position, status, starts_at, ends_at)
  on public.featured_sellers to anon, authenticated;

grant select on public.profiles, public.contacts, public.favorites, public.follows, public.reports,
  public.seller_stats_daily, public.product_stats_daily to authenticated;
grant insert (id, first_name, country_code, city_id, language) on public.profiles to authenticated;
grant update (first_name, country_code, city_id, language) on public.profiles to authenticated;
grant insert, delete on public.favorites, public.follows to authenticated;
grant update (description, logo_key, stall_location, opening_hours, main_category_id) on public.sellers to authenticated;
grant insert (id, seller_id, category_id, title, description, price, price_negotiable, condition, sizes, colors, status)
  on public.products to authenticated;
grant update (category_id, title, description, price, price_negotiable, condition, sizes, colors, status, deleted_at)
  on public.products to authenticated;
grant insert, delete on public.product_images to authenticated;
grant update (position) on public.product_images to authenticated;

-- G. Politiques RLS --------------------------------------------------------
create policy read on public.countries for select to anon, authenticated using (active);
create policy read on public.cities for select to anon, authenticated using (true);
create policy read on public.markets for select to anon, authenticated using (active);
create policy read on public.categories for select to anon, authenticated using (active);
create policy read on public.report_reasons for select to anon, authenticated using (true);

create policy own_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');
create policy own_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active_user())) with check (id = (select auth.uid()));

create policy public_read on public.sellers for select to anon, authenticated
  using (status = 'verified' and deleted_at is null);
create policy own_read on public.sellers for select to authenticated using (id = (select private.my_seller_id()));
create policy staff_read on public.sellers for select to authenticated
  using ((select private.is_staff('moderator','admin')));
create policy own_update on public.sellers for update to authenticated
  using (id = (select private.my_seller_id()))
  with check (id = (select private.my_seller_id())
              and (logo_key is null or starts_with(logo_key, id::text || '/')));

create policy public_read on public.products for select to anon, authenticated
  using (status in ('active','sold_out') and deleted_at is null and exists
    (select 1 from public.sellers s where s.id = seller_id and s.status = 'verified' and s.deleted_at is null));
create policy own_read on public.products for select to authenticated using (seller_id = (select private.my_seller_id()));
create policy staff_read on public.products for select to authenticated
  using ((select private.is_staff('moderator','admin')));
create policy own_insert on public.products for insert to authenticated
  with check (seller_id = (select private.my_seller_id()) and status <> 'removed');
create policy own_update on public.products for update to authenticated
  using (seller_id = (select private.my_seller_id()) and status <> 'removed' and deleted_at is null)
  with check (seller_id = (select private.my_seller_id()) and status <> 'removed');

create policy read on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));   -- hérite des règles produits
create policy own_insert on public.product_images for insert to authenticated
  with check (starts_with(storage_key, (select private.my_seller_id())::text || '/' || product_id::text || '/')
    and exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select private.my_seller_id())));
create policy own_update on public.product_images for update to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select private.my_seller_id())))
  with check (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select private.my_seller_id())));
create policy own_delete on public.product_images for delete to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select private.my_seller_id())));

create policy public_read on public.reviews for select to anon, authenticated using (status = 'published');
create policy staff_read on public.reviews for select to authenticated
  using ((select private.is_staff('moderator','admin')));

create policy public_read on public.featured_sellers for select to anon, authenticated
  using (status = 'active' and now() between coalesce(starts_at, now()) and coalesce(ends_at, now()));

create policy own_read on public.contacts for select to authenticated using (client_id = (select auth.uid()));
create policy own_read on public.favorites for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_active_user()));
create policy own_delete on public.favorites for delete to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.follows for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.follows for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_active_user()));
create policy own_delete on public.follows for delete to authenticated using (user_id = (select auth.uid()));

create policy own_read on public.reports for select to authenticated using (reporter_id = (select auth.uid()));
create policy staff_read on public.reports for select to authenticated
  using ((select private.is_staff('moderator','admin')));

create policy own_read on public.seller_stats_daily for select to authenticated
  using (seller_id = (select private.my_seller_id()));
create policy own_read on public.product_stats_daily for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select private.my_seller_id())));

-- H. Clé serveur (service_role) : uniquement côté serveur, jamais dans l'appli ni le navigateur
grant select, insert, update, delete on all tables in schema public to service_role;
grant select, insert, update, delete on all tables in schema private to service_role;
revoke update, delete on private.audit_logs, private.moderation_actions from service_role;

-- I. Droit à l'effacement d'un vendeur : la boutique disparaît avec le compte, les pièces sont purgées sous 90 jours
create function private.close_orphan_shop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null and old.user_id is not null then
    update public.sellers set deleted_at = now() where id = new.seller_id;
    update private.seller_identities set purge_after = coalesce(purge_after, current_date + 90) where seller_id = new.seller_id;
  end if;
  return new;
end $$;
revoke all on function private.close_orphan_shop() from public, anon, authenticated;
create trigger close_orphan_shop after update of user_id on private.seller_private
  for each row execute function private.close_orphan_shop();
