\set ON_ERROR_STOP on
\o /dev/null
begin;
set local client_min_messages = notice;
-- Base vidée le temps du test : les données de démonstration reviennent à la fin (rollback)
set local session_replication_role = replica;
do $$ declare f text; begin
  for f in select c.oid::regclass from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname in ('public','private')
      and c.relname not in ('countries','cities','markets','categories','report_reasons','roles','role_permissions','platform_settings','subscription_plans') loop
    execute 'delete from ' || f; end loop;
  delete from auth.sessions; delete from auth.identities; delete from auth.users;
end $$;
update private.platform_settings set value = '["whatsapp","sms","email"]' where key = 'code_channels';
set local session_replication_role = origin;
create schema t; grant usage on schema t to public;
create function t.ok(n text, q text) returns void language plpgsql as $$
begin execute q; raise notice 'PASS %', n; exception when others then raise notice 'FAIL % : %', n, sqlerrm; end $$;
-- Le refus doit venir de la BONNE règle : `want` est le code ou le texte attendu ('0' = aucune ligne touchée)
create function t.deny(n text, want text, q text) returns void language plpgsql as $$
declare c int;
begin
  begin execute q; get diagnostics c = row_count; raise exception 'open:%', c;
  exception when others then
    if sqlerrm like 'open:%' then
      raise notice '% % %', case when want = '0' and sqlerrm = 'open:0' then 'PASS' else 'FAIL' end, n, case when want = '0' and sqlerrm = 'open:0' then '' else ': accès ouvert' end;
    elsif sqlstate = want or sqlerrm ~ want then raise notice 'PASS % (%)', n, left(sqlerrm, 60);
    else raise notice 'FAIL % : refusé pour une autre raison, %', n, sqlerrm; end if;
  end;
end $$;
create function t.eq(n text, q text, want text) returns void language plpgsql as $$
declare got text;
begin execute q into got; if got is not distinct from want then raise notice 'PASS %', n;
  else raise notice 'FAIL % : % au lieu de %', n, got, want; end if;
exception when others then raise notice 'FAIL % : %', n, sqlerrm; end $$;
-- Rôle + jeton. Personnel : mot de passe, double authentification et session ouverte.
create function t.login(u text, aal text default 'aal1', method text default 'otp') returns void language plpgsql security definer as $$
declare sid uuid;
begin
  if u is null then perform set_config('request.jwt.claims', '', true); return; end if;
  select id into sid from auth.sessions where user_id = u::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal, 'session_id', sid,
    'amr', json_build_array(json_build_object('method', method, 'timestamp', extract(epoch from now())::int)))::text, true);
end $$;
create function t.aged(u text, method text, age int) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', method, 'timestamp', extract(epoch from now())::int - age)))::text, true);
end $$;
create function t.staff(u text) returns void language sql as $$ select t.login(u, 'aal2', 'password') $$;
grant execute on all functions in schema t to public;

\set c '00000000-0000-4000-8000-00000000000c'
\set v '00000000-0000-4000-8000-00000000000a'
\set w '00000000-0000-4000-8000-00000000000b'
\set n '00000000-0000-4000-8000-00000000000e'
\set e '00000000-0000-4000-8000-000000000010'
\set sa '00000000-0000-4000-8000-000000000001'
\set mod '00000000-0000-4000-8000-000000000002'
\set ci '00000000-0000-4000-8000-000000000003'
\set hr '00000000-0000-4000-8000-000000000004'
\set n3 '00000000-0000-4000-8000-000000000007'
\set n2 '00000000-0000-4000-8000-000000000006'
\set new '00000000-0000-4000-8000-000000000005'
insert into auth.users (id, email, phone, phone_confirmed_at, email_confirmed_at, last_sign_in_at)
  select id::uuid, mail, tel, case when tel is not null then now() end, case when mail is not null then now() end, now()
  from (values (:'c', null, '24100000001'), (:'v', null, '24100000002'), (:'w', null, '24100000003'), (:'e', 'e@gapin.test', null),
    (:'sa', 'sa@gapin.test', null), (:'mod', 'mod@gapin.test', null), (:'ci', 'ci@gapin.test', null), (:'hr', 'hr@gapin.test', null)) x(id, mail, tel);
insert into auth.users (id) values (:'n');
insert into auth.users (id, email, email_confirmed_at, created_at) values (:'new', 'new@gapin.test', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) select gen_random_uuid(), id, now(), now() from auth.users where email like '%@gapin.test';
select id as cat from public.categories where slug = 'chaussures' \gset
select id as ga_city from public.cities where country_code = 'GA' limit 1 \gset
select id as ga_market from public.markets where slug = 'mont-bouet' \gset
-- Un second pays ouvert, pour vérifier les frontières
update public.countries set status = 'open', product_quota = 2 where code = 'CI';
insert into public.cities (id, country_code, name) values ('10000000-0000-4000-8000-0000000000c1', 'CI', 'Abidjan');

-- 1. Comptes ---------------------------------------------------------------------
set local role authenticated;
select t.login(:'c');
select t.deny('profil sans accepter les conditions', 'terms_required', format('insert into public.profiles (id, first_name) values (%L, ''Ana'')', :'c'));
select t.deny('profil avec une ancienne version des conditions', 'terms_required', format('insert into public.profiles (id, terms_version) values (%L, ''vieille'')', :'c'));
select t.deny('profil au nom d''un autre', 'row-level security', format('insert into public.profiles (id, terms_version) values (%L, ''brouillon'')', :'v'));
select t.deny('la date d''acceptation ne se choisit pas', '42501', format('insert into public.profiles (id, terms_version, terms_accepted_at) values (%L, ''brouillon'', now())', :'c'));
select t.ok('profil client', format('insert into public.profiles (id, first_name, country_code, terms_version) values (%L, ''Ana'', ''GA'', ''brouillon'')', :'c'));
reset role;
insert into public.profiles (id, first_name, country_code, terms_version) select id, 'Test', 'GA', 'brouillon' from auth.users where id in (:'v', :'w', :'n', :'e');
select t.deny('ville d''un autre pays refusée', '23503', format('update public.profiles set city_id = ''10000000-0000-4000-8000-0000000000c1'' where id = %L', :'c'));
select t.ok('ville de son pays acceptée', format('update public.profiles set city_id = %L where id = %L', :'ga_city', :'c'));

-- 2. Boutiques : le serveur seulement -------------------------------------------
create function t.shop(u text, name text, cc text, wa text, h text) returns text language sql as $$
  select format('select public.create_my_shop(%L, gen_random_uuid(), %L, %L, null, ''A1'', decode(repeat(%L,40),''hex''), decode(repeat(%L,32),''hex''), null)', u, name, cc, wa, h) $$;
grant execute on function t.shop to public;
set local role authenticated; select t.login(:'v');
select t.deny('créer sa boutique sans passer par le serveur', '42501', t.shop(:'v', 'Chez V', 'GA', 'a1', 'a1'));
select t.deny('changer son numéro sans passer par le serveur', '42501', format('select public.change_shop_identity(%L, null, null, ''\x01'', ''\x01'')', :'v'));
set local role service_role; select t.login(null);
select t.deny('compte sans téléphone ni e-mail vérifié', 'profile_required', t.shop(:'n', 'Chez N', 'GA', 'c3', 'c3'));
select t.deny('compte vérifié par e-mail seulement : téléphone exigé', 'phone_required', t.shop(:'e', 'Chez E', 'GA', 'c4', 'c4'));
select t.deny('boutique dans un pays pas encore ouvert', 'country_closed', t.shop(:'v', 'Chez V', 'CM', 'a1', 'a1'));
select t.deny('marché d''un autre pays', 'bad_market', format('select public.create_my_shop(%L, gen_random_uuid(), ''Chez V'', ''CI'', %L, null, ''\xa1'', decode(repeat(''a1'',32),''hex''), null)', :'v', :'ga_market'));
select t.deny('boutique sans les règles vendeurs acceptées', 'consent_required', t.shop(:'v', 'Chez V', 'GA', 'a1', 'a1'));
select t.deny('accord sur une version périmée', 'consent_outdated', format('select public.record_consent(%L, ''seller_rules'', ''vieille'')', :'v'));
select t.deny('texte inconnu', 'consent_outdated', format('select public.record_consent(%L, ''autre'', ''brouillon'')', :'v'));
set local role authenticated; select t.login(:'v');
select t.deny('s''inventer un accord sans le serveur', '42501', format('select public.record_consent(%L, ''seller_rules'', ''brouillon'')', :'v'));
select t.deny('lire le registre des accords', '42501', 'select * from private.consents');
set local role service_role; select t.login(null);
select t.ok('V accepte les règles vendeurs', format('select public.record_consent(%L, ''seller_rules'', ''brouillon'')', :'v'));
select t.ok('W aussi', format('select public.record_consent(%L, ''seller_rules'', ''brouillon'')', :'w'));
select t.ok('V ouvre sa boutique', t.shop(:'v', 'Chez V', 'GA', 'a1', 'a1'));
select t.deny('deuxième boutique pour V', '.', t.shop(:'v', 'Encore V', 'GA', 'a2', 'a2'));
select t.deny('même WhatsApp pour une autre boutique', 'whatsapp_taken', t.shop(:'w', 'Chez W', 'CI', 'a1', 'a1'));
select t.ok('W ouvre sa boutique en Côte d''Ivoire', t.shop(:'w', 'Chez W', 'CI', 'b2', 'b2'));
reset role;
select seller_id as sv from private.seller_private where user_id = :'v' \gset
select seller_id as sw from private.seller_private where user_id = :'w' \gset

-- 3. Pièces d'identité -----------------------------------------------------------
create function t.idcard(u text, s text, h text, kind text default 'cni', expiry text default '2099-01-01') returns text language sql as $$
  select format('select public.submit_identity(%L, %L, %L, ''\x01'', %L::bytea, %L, ''f'', null, ''s'', 1)', u, s, kind, h, expiry) $$;
grant execute on function t.idcard to public;
set local role authenticated; select t.login(:'v');
select t.deny('envoyer une pièce sans passer par le serveur', '42501', t.idcard(:'v', :'sv', '\xaa'));
set local role service_role; select t.login(null);
select t.deny('pièce déposée sur la boutique d''un autre', 'not_allowed', t.idcard(:'w', :'sv', '\xaa'));
select t.deny('pièce expirée', 'expired_document', t.idcard(:'v', :'sv', '\xaa', 'cni', '2020-01-01'));
reset role; update public.countries set accepted_id_types = '{passport}' where code = 'CI';
set local role service_role;
select t.deny('type de pièce refusé par le pays', 'id_type_refused', t.idcard(:'w', :'sw', '\xbb', 'cni'));
select t.deny('pièce sans accord du vendeur', 'consent_required', t.idcard(:'v', :'sv', '\xaa'));
select t.ok('V accepte la vérification', format('select public.record_consent(%L, ''identity'', ''brouillon'')', :'v'));
select t.ok('W aussi (pièce)', format('select public.record_consent(%L, ''identity'', ''brouillon'')', :'w'));
select t.ok('V envoie sa pièce', t.idcard(:'v', :'sv', '\xaa'));
select t.deny('la même pièce pour une autre boutique', '.', t.idcard(:'w', :'sw', '\xaa', 'passport'));
select t.ok('W envoie sa pièce', t.idcard(:'w', :'sw', '\xbb', 'passport'));

-- 4. Personnel : rôles, droits, pays ----------------------------------------------
select t.ok('premier super admin', format('select public.create_first_admin(%L, ''Super'')', :'sa'));
select t.deny('un second « premier » super admin', 'already_done', format('select public.create_first_admin(%L, ''Pirate'')', :'v'));
reset role;
select id as r_super from private.roles where is_locked \gset
insert into private.roles (id, name) values ('20000000-0000-4000-8000-000000000001', 'Test modération'), ('20000000-0000-4000-8000-000000000002', 'Test équipe');
insert into private.role_permissions select '20000000-0000-4000-8000-000000000001', p from unnest(array['vendors','validate','ids','reports']) p;
insert into private.role_permissions select '20000000-0000-4000-8000-000000000002', p from unnest(array['team','vendors']) p;
insert into private.staff (user_id, role_id, full_name, status) values (:'mod', '20000000-0000-4000-8000-000000000001', 'Modo GA', 'active'),
  (:'ci', '20000000-0000-4000-8000-000000000001', 'Modo CI', 'active'), (:'hr', '20000000-0000-4000-8000-000000000002', 'Équipe GA', 'active');
insert into private.staff_countries values (:'mod', 'GA'), (:'ci', 'CI'), (:'hr', 'GA');
set local role authenticated;
select t.login(:'v');
select t.deny('vendeur s''ajoute au personnel', '42501', format('insert into private.staff (user_id, role_id, full_name) values (%L, %L, ''x'')', :'v', :'r_super'));
select t.deny('vendeur s''auto-valide (écriture)', '42501', 'update public.sellers set status = ''verified''');
select t.deny('vendeur s''auto-valide (fonction)', 'not_allowed', format('select public.decide_seller(%L, ''approved'')', :'sv'));
select t.eq('client : pas membre de l''équipe', 'select public.staff_context() ->> ''state''', 'not_staff');
select t.login(:'mod', 'aal1', 'password');
select t.deny('sans double authentification : pièce fermée', 'not_allowed', format('select * from public.open_identity(%L)', :'sv'));
select t.eq('l''écran demande la double authentification', 'select public.staff_context() ->> ''state''', 'mfa_required');
select t.login(:'mod', 'aal2', 'otp');
select t.deny('double authentification sans mot de passe : pièce fermée', 'not_allowed', format('select * from public.open_identity(%L)', :'sv'));
select t.staff(:'mod');
select t.eq('modérateur du pays ouvre la pièce', format('select count(*) from public.open_identity(%L)', :'sv'), '1');
select t.deny('pièce d''un vendeur d''un autre pays', 'not_allowed', format('select * from public.open_identity(%L)', :'sw'));
select t.deny('décision hors de son pays', 'not_allowed', format('select public.decide_seller(%L, ''approved'')', :'sw'));
select t.eq('boutiques vues : son pays seulement', 'select count(*) from public.sellers', '1');
select t.deny('suspendre sans le droit', 'not_allowed', format('select public.decide_seller(%L, ''suspended'', ''essai'')', :'sv'));
select t.deny('supprimer sans le droit', 'not_allowed', format('select public.delete_seller(%L, ''Chez V'', ''essai'')', :'sv'));
select t.deny('lire le journal sans le droit', 'not_allowed', 'select * from public.read_audit(null, null, 10)');
select t.deny('créer un rôle sans être super admin', 'not_allowed', 'select public.save_role(null, ''Moi'', array[''del''])');
select t.deny('changer un réglage sans le droit', 'not_allowed', 'select public.update_setting(''maintenance_mode'', ''true'')');
select t.deny('changer un pays sans le droit', 'not_allowed', 'select public.save_country(''GA'', ''closed'', 1, 1, ''{cni}'', 1)');
select t.deny('refus sans motif', 'reason_required', format('select public.decide_seller(%L, ''rejected'')', :'sv'));
select t.ok('validation de V', format('select public.decide_seller(%L, ''approved'')', :'sv'));
select t.deny('valider deux fois', 'bad_status', format('select public.decide_seller(%L, ''approved'')', :'sv'));
select t.staff(:'ci'); select t.ok('validation de W par son pays', format('select public.decide_seller(%L, ''approved'')', :'sw'));
reset role;
select t.eq('ouverture de pièce journalisée, avec le pays', 'select country_code from private.audit_logs where action = ''identity.view''', 'GA');
select t.deny('journal non modifiable', '.', 'update private.audit_logs set action = ''x''');
select t.deny('journal non effaçable', '.', 'delete from private.audit_logs');

-- Personne ne se donne plus que ce qu'il a
set local role authenticated; select t.staff(:'hr');
select t.deny('donner un rôle qui dépasse le sien', 'not_allowed', format('select public.set_staff(%L, ''20000000-0000-4000-8000-000000000001'', ''{GA}'', ''active'')', :'mod'));
select t.deny('changer son propre rôle', 'own_account', format('select public.set_staff(%L, ''20000000-0000-4000-8000-000000000002'', ''{GA,CI}'', ''active'')', :'hr'));
select t.deny('se fabriquer un super admin', 'not_allowed', format('select public.invite_staff(%L, ''X'', %L, ''{GA}'', ''fr'')', :'new', :'r_super'));
select t.deny('inviter dans un autre pays', 'not_allowed', format('select public.invite_staff(%L, ''X'', ''20000000-0000-4000-8000-000000000002'', ''{CI}'', ''fr'')', :'new'));
select t.deny('toucher au super admin', 'not_allowed', format('select public.set_staff(%L, ''20000000-0000-4000-8000-000000000002'', ''{GA}'', ''suspended'')', :'sa'));
select t.deny('inviter un compte client déjà existant', 'not_allowed', format('select public.invite_staff(%L, ''X'', ''20000000-0000-4000-8000-000000000002'', ''{GA}'', ''fr'')', :'c'));
select t.ok('inviter dans son pays', format('select public.invite_staff(%L, ''Nouvelle'', ''20000000-0000-4000-8000-000000000002'', ''{GA}'', ''fr'')', :'new'));
reset role; update private.staff set invite_expires_at = now() - interval '1 minute' where user_id = :'new';
set local role authenticated; select t.staff(:'new');
select t.eq('invitation expirée après 30 minutes', 'select public.staff_context() ->> ''state''', 'invite_expired');
reset role; update private.staff set invite_expires_at = now() + interval '1 minute' where user_id = :'new';
set local role authenticated; select t.staff(:'new');
select t.eq('première connexion complète : invitation acceptée', 'select public.staff_context() ->> ''state''', 'ok');
select t.staff(:'sa');
select t.eq('super admin : 15 droits', 'select jsonb_array_length(public.staff_context() -> ''permissions'')', '15');
select t.deny('le rôle super admin est verrouillé', '.', format('select public.save_role(%L, ''Vide'', ''{}'')', :'r_super'));
select t.deny('le dernier super admin reste', 'own_account', format('select public.set_staff(%L, ''20000000-0000-4000-8000-000000000002'', ''{GA}'', ''suspended'')', :'sa'));
select t.deny('rôle utilisé non supprimable', 'role_in_use', 'select public.delete_role(''20000000-0000-4000-8000-000000000001'')');
select t.deny('réglage mal formé', 'invalid_data', 'select public.update_setting(''identity_purge_days'', ''9999'')');
select t.deny('voie d''envoi inconnue', 'invalid_data', 'select public.update_setting(''code_channels'', ''["pigeon"]'')');
select t.ok('super admin change un réglage', 'select public.update_setting(''verification_delay_hours'', ''24'')');
select t.deny('compte d''essai en majuscules refusé', 'invalid_data', 'select public.update_setting(''test_accounts'', ''["A@b.com"]'')');
select t.deny('compte d''essai qui n''est pas une adresse', 'invalid_data', 'select public.update_setting(''test_accounts'', ''[42]'')');
select t.ok('super admin inscrit un compte d''essai', 'select public.update_setting(''test_accounts'', ''["essai@exemple.com"]'')');
select t.ok('puis vide la liste', 'select public.update_setting(''test_accounts'', ''[]'')');
select t.eq('il lit le journal de tous les pays', 'select (count(*) > 5)::text from public.read_audit(null, null, 100)', 'true');
reset role;
select t.deny('dernier super admin, même en écriture directe', 'last_super_admin', format('update private.staff set status = ''suspended'' where user_id = %L', :'sa'));
update auth.sessions set created_at = now() - interval '13 hours' where user_id = :'sa';
set local role authenticated; select t.staff(:'sa');
select t.eq('session du back-office finie après 12 h', 'select public.staff_context() ->> ''state''', 'expired');
select t.deny('et ses droits avec elle', 'not_allowed', 'select public.get_settings()');
reset role; update auth.sessions set created_at = now() where user_id = :'sa';

-- Accès de secours : mêmes limites que pour changer un rôle
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), :'new', 'totp', 'verified', now(), now());
set local role authenticated; select t.staff(:'mod');
select t.deny('réinitialiser un accès sans le droit', 'not_allowed', format('select public.reset_staff_access(%L)', :'new'));
select t.staff(:'hr');
select t.deny('réinitialiser son propre accès', 'own_account', format('select public.reset_staff_access(%L)', :'hr'));
select t.deny('réinitialiser le super admin', 'not_allowed', format('select public.reset_staff_access(%L)', :'sa'));
select t.deny('réinitialiser un rôle plus fort', 'not_allowed', format('select public.reset_staff_access(%L)', :'mod'));
select t.deny('rétrograder un rôle plus fort', 'not_allowed', format('select public.set_staff(%L, ''20000000-0000-4000-8000-000000000002'', ''{GA}'', ''active'')', :'mod'));
select t.deny('annuler un membre déjà actif', 'bad_status', format('select public.cancel_invite(%L)', :'new'));
select t.ok('réinitialiser un membre de son pays', format('select public.reset_staff_access(%L)', :'new'));
reset role;
select t.eq('appareils et sessions effacés', format('select (select count(*) from auth.mfa_factors where user_id = %L) + (select count(*) from auth.sessions where user_id = %L)', :'new', :'new'), '0');
\set guest '00000000-0000-4000-8000-000000000099'
insert into auth.users (id, email, created_at) values (:'guest', 'invite@gapin.test', now());
set local role authenticated; select t.staff(:'hr');
select t.ok('invitation à annuler', format('select public.invite_staff(%L, ''Invité'', ''20000000-0000-4000-8000-000000000002'', ''{GA}'', ''fr'')', :'guest'));
select t.ok('invitation annulée', format('select public.cancel_invite(%L)', :'guest'));
select t.ok('appareil ajouté, journalisé', 'select public.log_my_device(true)');
select t.login(:'v');
select t.deny('client : journal des appareils', 'not_allowed', 'select public.log_my_device(true)');
select t.deny('client : réinitialiser un accès', 'not_allowed', format('select public.reset_staff_access(%L)', :'hr'));
select t.deny('client : décider', 'not_allowed', format('select public.decide_seller_seen(%L, ''approved'', null, now())', :'sv'));
select t.staff(:'mod');
select t.deny('décision sur une version dépassée', 'changed', format('select public.decide_seller_seen(%L, ''resubmit'', ''essai'', now() - interval ''1 day'')', :'sv'));
reset role;
select t.eq('invitation annulée : compte disparu', format('select count(*) from auth.users where id = %L', :'guest'), '0');

-- 5. Produits --------------------------------------------------------------------
set local role authenticated; select t.login(:'v');
select t.ok('vendeur ajoute un produit', format($q$insert into public.products (id,seller_id,category_id,title,price) values ('00000000-0000-4000-8000-0000000000f1',%L,%L,'Basket blanche',15000)$q$, :'sv', :'cat'));
select t.eq('devise du pays', 'select currency from public.products', 'XAF');
select t.deny('produit chez un autre vendeur', 'row-level security', format($q$insert into public.products (seller_id,category_id,title) values (%L,%L,'Faux')$q$, :'sw', :'cat'));
select t.deny('gonfler sa note (boutique)', '42501', 'update public.sellers set rating_avg = 5');
select t.deny('gonfler sa note (produit)', '42501', 'update public.products set rating_avg = 5');
select t.deny('gonfler ses abonnés', '42501', 'update public.sellers set followers_count = 999');
select t.deny('image dans le dossier d''un autre', 'row-level security|check', format($q$insert into public.product_images (product_id,storage_key,position) values ('00000000-0000-4000-8000-0000000000f1','%s/x/a.webp',0)$q$, :'sw'));
select t.ok('image dans son dossier', format($q$insert into public.product_images (product_id,storage_key,position) values ('00000000-0000-4000-8000-0000000000f1','%s/00000000-0000-4000-8000-0000000000f1/a.webp',0)$q$, :'sv'));
select t.deny('chemin d''image qui remonte d''un dossier', 'product_images_key_format', format($q$insert into public.product_images (product_id,storage_key,position) values ('00000000-0000-4000-8000-0000000000f1','%s/00000000-0000-4000-8000-0000000000f1/../x.webp',1)$q$, :'sv'));
select t.deny('dépôt direct d''une photo sans passer par le serveur', '42501|row-level security', $q$insert into storage.objects (bucket_id, name) values ('products', 'a/b.webp')$q$);
select t.ok('29 produits de plus', format($q$do $d$ begin for i in 1..29 loop insert into public.products (seller_id,category_id,title) values (%L,%L,'Produit '||i); end loop; end $d$$q$, :'sv', :'cat'));
select t.deny('31e produit au Gabon', 'quota_products', format($q$insert into public.products (seller_id,category_id,title) values (%L,%L,'trop')$q$, :'sv', :'cat'));
select t.deny('liste de tailles démesurée', 'products_lists_size', $q$update public.products set sizes = array[repeat('x', 4000)]$q$);
select t.login(:'w');
select t.deny('W modifie les produits de V', '0', 'update public.products set price = 1');
select t.deny('W supprime les images de V', '0', 'delete from public.product_images');
select t.ok('2 produits en Côte d''Ivoire', format($q$insert into public.products (seller_id,category_id,title) values (%L,%L,'Pagne'),(%L,%L,'Sac')$q$, :'sw', :'cat', :'sw', :'cat'));
select t.eq('devise de la Côte d''Ivoire', 'select distinct currency from public.products p where seller_id = private.my_seller_id()', 'XOF');
select t.deny('le quota suit le pays : 3e refusé', 'quota_products', format($q$insert into public.products (seller_id,category_id,title) values (%L,%L,'trop')$q$, :'sw', :'cat'));

reset role;
select t.eq('le stockage des photos est privé', $q$select public::text from storage.buckets where id = 'products'$q$, 'false');

-- 6. Visiteur ---------------------------------------------------------------------
set local role anon; select t.login(null);
select t.eq('visiteur voit les boutiques vérifiées', 'select count(*) from public.sellers', '2');
select t.eq('compteur de produits juste', format('select products_count from public.sellers where id = %L', :'sv'), '30');
select t.deny('numéros WhatsApp', '42501', 'select * from private.seller_private');
select t.deny('pièces', '42501', 'select * from private.seller_identities');
select t.deny('profils', '42501', 'select * from public.profiles');
select t.deny('contacter sans compte', '42501', format('select * from public.contact_seller(%L)', :'sv'));
select t.deny('écrire', '42501', 'delete from public.products');
select t.deny('vider une table', '42501', 'truncate public.products cascade');
select t.deny('lire l''état d''une demande de code', '42501', 'select public.take_code_channel(''x'')');
select t.eq('recherche malgré la faute et l''accent', $q$select count(*) from public.search_products('GA', 'baskét')$q$, '1');
select t.eq('recherche : pluriel', $q$select count(*) from public.search_products('GA', 'baskets blanches')$q$, '1');
select t.eq('recherche limitée au pays', $q$select count(*) from public.search_products('CI', 'basket')$q$, '0');
select t.eq('pagination sans doublon ni oubli', $q$with a as (select * from public.search_products('GA', p_limit => 20)),
  l as (select id, created_at from a order by created_at, id limit 1),
  b as (select s.* from l, public.search_products('GA', p_limit => 40, p_after_id => l.id, p_after_at => l.created_at) s)
  select count(distinct id) || '/' || count(*) from (select id from a union all select id from b) x$q$, '30/30');
reset role; update public.countries set status = 'preparing' where code = 'CI';
set local role anon;
select t.eq('pays fermé : ses boutiques disparaissent', 'select count(*) from public.sellers', '1');
reset role; update public.countries set status = 'open' where code = 'CI';

-- 7. Contact, avis, signalement ------------------------------------------------------
set local role authenticated; select t.login(:'n');
select t.deny('compte non vérifié ne contacte pas', 'not_allowed', format('select * from public.contact_seller(%L)', :'sv'));
select t.login(:'v');
select t.deny('se contacter soi-même', 'own_shop', format('select * from public.contact_seller(%L)', :'sv'));
select t.login(:'c');
select t.eq('client vérifié obtient le numéro (chiffré)', format($q$select encode(whatsapp_enc,'hex') from public.contact_seller(%L,'00000000-0000-4000-8000-0000000000f1')$q$, :'sv'), repeat('a1',40));
select t.deny('forger un contact', '42501', format('insert into public.contacts (client_id,seller_id) values (%L,%L)', :'c', :'sv'));
select t.deny('avis avant 24 h', 'no_eligible_contact', $q$select public.create_review('00000000-0000-4000-8000-0000000000f1',5)$q$);
select t.deny('avis en écriture directe', '42501', format($q$insert into public.reviews (seller_id,product_id,rating) values (%L,'00000000-0000-4000-8000-0000000000f1',5)$q$, :'sv'));
select t.ok('suivre une boutique', format('insert into public.follows (user_id, seller_id) values (%L, %L)', :'c', :'sv'));
select t.eq('compteur d''abonnés', format('select followers_count from public.sellers where id = %L', :'sv'), '1');
select t.ok('se désabonner puis se réabonner', format('delete from public.follows where seller_id = %1$L; insert into public.follows (user_id, seller_id) values (%2$L, %1$L)', :'sv', :'c'));
reset role;
select t.eq('un seul avis au vendeur par client et par jour', $q$select count(*) from public.notifications where kind = 'follower'$q$, '1');
set local role authenticated; select t.login(:'c');
set local role service_role; select t.login(null);
select t.eq('pas d''invitation à noter avant 24 h', 'select public.invite_reviews()', '0');
reset role; update public.contacts set created_at = now() - interval '25 hours';
set local role authenticated; select t.login(:'c');
select t.deny('un client ne lance pas les invitations', '42501', 'select public.invite_reviews()');
set local role service_role; select t.login(null);
select t.eq('invitation à noter après 24 h', 'select public.invite_reviews()', '1');
select t.eq('une seule invitation par contact', 'select public.invite_reviews()', '0');
reset role;
set local role authenticated; select t.login(:'c');
select t.eq('le client la voit, comptée dans ses non lues', $q$select (public.my_session()->'unread'->>'client') || (select count(*) from public.notifications where kind = 'review_invite')$q$, '11');
reset role;
set local role authenticated; select t.login(:'c');
select t.ok('avis après contact', $q$select public.create_review('00000000-0000-4000-8000-0000000000f1',4,'bien')$q$);
select t.deny('second avis sur le même produit', '.', $q$select public.create_review('00000000-0000-4000-8000-0000000000f1',5)$q$);
select t.ok('signalement', format($q$select public.create_report('seller',%L,(select min(id) from public.report_reasons),'test')$q$, :'sv'));
select t.deny('signalement en double', '.', format($q$select public.create_report('seller',%L,(select min(id) from public.report_reasons),'x')$q$, :'sv'));
select t.deny('signalement d''une cible inventée', 'not_found', $q$select public.create_report('seller',gen_random_uuid(),(select min(id) from public.report_reasons),'x')$q$);
select t.deny('changer son statut de compte', '42501', 'update public.profiles set status = ''active''');
select t.deny('lire l''auteur des avis', '42501', 'select * from private.review_authors');
select t.login(:'v');
select t.eq('vendeur ne voit pas qui l''a contacté', 'select count(*) from public.contacts', '0');
select t.eq('ni les signalements contre lui', 'select count(*) from public.reports', '0');
select t.eq('il reçoit ses notifications', 'select (count(*) >= 3)::text from public.notifications', 'true');
select t.deny('il ne les réécrit pas', '42501', 'update public.notifications set title = ''x''');
select t.ok('réponse à un avis', $q$select public.reply_review((select id from public.reviews limit 1), 'Merci')$q$);
select t.staff(:'ci'); select t.eq('modérateur d''un autre pays ne voit pas le signalement', 'select count(*) from public.reports', '0');
select t.deny('ni ne retire le produit', 'not_allowed', $q$select public.moderate_product('00000000-0000-4000-8000-0000000000f1', true, 'essai')$q$);
select t.staff(:'mod'); select t.eq('celui du pays le voit', 'select count(*) from public.reports', '1');
select t.ok('il le traite', $q$select public.handle_report((select id from public.reports), 'closed', 'Sans suite')$q$);

-- 7 bis. Statistiques du vendeur ------------------------------------------------------
set local role authenticated; select t.login(:'c');
select t.deny('gonfler ses vues sans le serveur', '42501', $q$select public.record_views('{}', '{}', null)$q$);
select t.deny('statistiques sans boutique', 'not_allowed', 'select public.my_shop_stats(7)');
select t.ok('mise en favori', format($q$insert into public.favorites (user_id, product_id) values (%L,'00000000-0000-4000-8000-0000000000f1')$q$, :'c'));
set local role anon;
select t.deny('statistiques sans compte', '42501', 'select public.my_shop_stats(7)');
set local role service_role;
select t.ok('lot de vues', format($q$select public.record_views(array['00000000-0000-4000-8000-0000000000f1','00000000-0000-4000-8000-0000000000f1']::uuid[], array[%L]::uuid[], 'ip-1')$q$, :'sv'));
reset role;
update public.products set status = 'hidden' where seller_id = :'sv' and title = 'Produit 1';
select id as hidden_product from public.products where seller_id = :'sv' and title = 'Produit 1' \gset
set local role service_role;
select t.ok('produit masqué : ignoré', format($q$select public.record_views(array[%L]::uuid[], '{}', 'ip-1')$q$, :'hidden_product'));
select t.ok('200 lots de la même adresse', format($q$do $d$ begin for i in 1..200 loop perform public.record_views('{}', array[%L]::uuid[], 'ip-2'); end loop; end $d$$q$, :'sv'));
reset role;
select t.eq('un produit répété ne compte qu''une fois par lot', $q$select views from public.product_stats_daily where product_id = '00000000-0000-4000-8000-0000000000f1'$q$, '1');
select t.eq('lots limités par adresse', format('select shop_views from public.seller_stats_daily where seller_id = %L and day = current_date', :'sv'), '121');
select t.eq('rien pour un produit invisible', format('select count(*) from public.product_stats_daily where product_id = %L', :'hidden_product'), '0');
update public.products set status = 'active' where id = :'hidden_product';
set local role authenticated; select t.login(:'v');
select t.eq('le vendeur lit ses totaux', $q$select concat_ws(' ', s->>'shop_views', s->>'product_views', s->>'favorites') from public.my_shop_stats(7) s$q$, '121 1 1');
reset role;

-- 7 ter. Adresse et position de la boutique -------------------------------------------
set local role authenticated; select t.login(:'c');
select t.deny('écrire un emplacement sans le serveur', '42501', format($q$select public.set_shop_location(%L, '\x01', '\x02')$q$, :'v'));
select t.eq('client : aucun emplacement', 'select count(*) from public.my_shop_location()', '0');
select t.deny('client : emplacement d''une boutique', 'not_allowed', format('select * from public.open_shop_location(%L)', :'sv'));
set local role service_role;
select t.deny('compte sans boutique', 'not_allowed', format($q$select public.set_shop_location(%L, '\x01', '\x02')$q$, :'c'));
select t.ok('le vendeur enregistre le sien', format($q$select public.set_shop_location(%L, '\x0a', '\x0b')$q$, :'v'));
set local role authenticated; select t.login(:'v');
select t.eq('le vendeur le relit', $q$select encode(address_enc,'hex') || encode(location_enc,'hex') from public.my_shop_location()$q$, '0a0b');
select t.deny('le vendeur passe par la porte de l''équipe', 'not_allowed', format('select * from public.open_shop_location(%L)', :'sv'));
set local role anon;
select t.deny('visiteur : emplacement', '42501', 'select * from public.my_shop_location()');
set local role authenticated; select t.staff(:'mod');
select t.eq('l''équipe de vérification le consulte', format($q$select encode(address_enc,'hex') from public.open_shop_location(%L)$q$, :'sv'), '0a');
reset role;
select t.eq('consultation au journal', $q$select count(*) from private.audit_logs where action = 'location.view'$q$, '1');

-- 8. Limite anti-aspiration des numéros
reset role;
do $$ declare s uuid; begin
  for i in 1..20 loop
    insert into public.sellers (shop_name,slug,country_code,status) values ('S'||i,'s'||i,'GA','verified') returning id into s;
    insert into private.seller_private (seller_id,whatsapp_enc) values (s,decode(repeat('ee',40),'hex'));
    insert into public.contacts (client_id,seller_id) values ('00000000-0000-4000-8000-00000000000c',s);
  end loop; end $$;
set local role authenticated; select t.login(:'c');
select t.deny('21e boutique en 24 h', 'rate_limited', format('select * from public.contact_seller(%L)', :'sw'));

-- 9. Changement d'identité, bannissement, purge ----------------------------------------
set local role service_role; select t.login(null);
select t.deny('prendre le WhatsApp d''une autre boutique', 'whatsapp_taken', format($q$select public.change_shop_identity(%L,null,null,decode(repeat('b2',40),'hex'),decode(repeat('b2',32),'hex'))$q$, :'v'));
select t.ok('changement de WhatsApp', format($q$select public.change_shop_identity(%L,null,null,decode(repeat('d4',40),'hex'),decode(repeat('d4',32),'hex'))$q$, :'v'));
set local role anon;
select t.eq('boutique retirée jusqu''à revérification', format('select count(*) from public.sellers where id = %L', :'sv'), '0');
select t.eq('ses produits aussi', format('select count(*) from public.products where seller_id = %L', :'sv'), '0');
set local role authenticated; select t.staff(:'mod');
select t.ok('revérification avec la pièce déjà validée', format('select public.decide_seller(%L, ''approved'')', :'sv'));
select t.ok('demander une nouvelle pièce après validation', format('select public.decide_seller(%L, ''resubmit'', ''Photo floue'')', :'sv'));
reset role;
select t.eq('l''ancienne pièce a une date de suppression', format('select (purge_after is not null)::text from private.seller_identities where seller_id = %L', :'sv'), 'true');
set local role service_role; select t.login(null);
select t.ok('le vendeur renvoie la même pièce sans blocage', t.idcard(:'v', :'sv', '\xaa'));
set local role authenticated; select t.staff(:'mod');
select t.ok('validation', format('select public.decide_seller(%L, ''approved'')', :'sv'));
select t.staff(:'sa');
select t.ok('bannissement', format('select public.decide_seller(%L, ''banned'', ''Arnaque'')', :'sv'));
select t.deny('valider une boutique bannie', 'bad_status', format('select public.decide_seller(%L, ''approved'')', :'sv'));
reset role;
select t.eq('pièce et téléphone bannis en liste noire', 'select count(*) from private.blacklist', '2');
select t.eq('toutes ses pièces seront supprimées', format('select count(*) from private.seller_identities where seller_id = %L and purge_after is null', :'sv'), '0');
select t.eq('son compte est bloqué', format('select status from public.profiles where id = %L', :'v'), 'banned');
set local role service_role; select t.login(null);
select t.deny('le banni ne se réactive pas', 'not_allowed', format($q$select public.change_shop_identity(%L,'Retour',null,null,null)$q$, :'v'));
select t.deny('son WhatsApp ne sert plus à personne', 'not_allowed', t.shop(:'c', 'Prête-nom', 'GA', 'd4', 'd4'));
select public.record_consent(:'c', 'seller_rules', 'brouillon');
select t.ok('C ouvre une boutique', t.shop(:'c', 'Chez C', 'GA', 'e5', 'e5'));
select t.deny('sa pièce non plus', 'not_allowed', t.idcard(:'c', (select id::text from public.sellers where shop_name = 'Chez C'), '\xaa'));

-- Compte suspendu : la boutique disparaît aussi
reset role; update public.profiles set status = 'suspended' where id = :'w';
select t.eq('compte suspendu : boutique suspendue', format('select status from public.sellers where id = %L', :'sw'), 'suspended');
set local role authenticated; select t.staff(:'sa');
select t.ok('rétablissement', format('select public.decide_seller(%L, ''restored'', ''Erreur'')', :'sw'));
select t.eq('la boutique revient avec sa pièce valide', format('select status from public.sellers where id = %L', :'sw'), 'verified');
select t.deny('suppression sans le nom exact', 'confirmation_mismatch', format('select public.delete_seller(%L, ''chez w'', ''essai'')', :'sw'));
select t.ok('à la une', format('select public.set_featured(%L, 1, 7)', :'sw'));
select t.deny('place déjà prise', 'slot_taken', format('select public.set_featured(%L, 1, 7)', :'sw'));
select t.eq('envoi à tous les clients du Gabon', 'select public.send_broadcast(''GA'', ''clients'', ''app'', ''Bonjour'')', '2');
select t.eq('tableau de bord', 'select (public.dashboard(null, 30) ->> ''clients'')', '5');
reset role; update private.seller_identities set id_expiry = current_date - 1 where seller_id = :'sw';
set local role service_role; select t.login(null);
select t.eq('ménage : pièce expirée', 'select public.housekeeping() ->> ''identities_expired''', '1');
reset role;
select t.eq('boutique retirée de la une et du site', format('select s.status || f.status from public.sellers s join public.featured_sellers f on f.seller_id = s.id where s.id = %L', :'sw'), 'draftended');

-- 10. Codes de connexion -----------------------------------------------------------------
set local role service_role;
select t.ok('demande de code', $q$select public.begin_code('n1', 'ip1', 'whatsapp')$q$);
select t.eq('le hook lit la voie choisie', $q$select public.take_code_channel('n1')$q$, 'whatsapp');
select t.eq('une seule fois', $q$select public.take_code_channel('n1')$q$, null);
select t.eq('un numéro jamais demandé n''a pas de laissez-passer', $q$select public.take_code_channel('n2')$q$, null);
select t.ok('4 autres demandes', $q$select public.begin_code('n1', 'ip1', 'sms') from generate_series(1,4)$q$);
select t.deny('6e code en une heure', 'rate_limited', $q$select public.begin_code('n1', 'ip1', 'sms')$q$);
select t.eq('8 essais permis, le 9e refusé', $q$select string_agg(public.begin_verify('n1', null)::text, ',') from generate_series(1,9)$q$, repeat('true,', 8) || 'false');
reset role; update private.platform_settings set value = '["email"]' where key = 'code_channels';
set local role service_role;
select t.deny('voie coupée par le réglage', 'channel_unavailable', $q$select public.begin_code('n3', null, 'sms')$q$);
reset role;
create function t.hook(u text, method text) returns text language sql as $$
  select coalesce(r -> 'error' ->> 'message', 'ok') from private.access_token_hook(jsonb_build_object('user_id', u, 'claims', '{}'::jsonb, 'authentication_method', method)) r $$;
update auth.users set recovery_sent_at = now() where id in (:'c', :'v', :'e');
select t.eq('mot de passe refusé à un client', format('select t.hook(%L, ''password'')', :'c'), 'password_not_allowed');
select t.eq('code accepté', format('select t.hook(%L, ''otp'')', :'c'), 'ok');
select t.eq('compte banni : aucune session', format('select t.hook(%L, ''otp'')', :'v'), 'account_blocked');
select t.eq('compte banni : session non prolongée', format('select t.hook(%L, ''token_refresh'')', :'v'), 'account_blocked');
select t.eq('membre de l''équipe : mot de passe accepté', format('select t.hook(%L, ''password'')', :'mod'), 'ok');
update auth.users set recovery_sent_at = now() - interval '11 minutes' where id = :'c';
select t.eq('code de plus de 10 minutes', format('select t.hook(%L, ''otp'')', :'c'), 'code_expired');
update private.platform_settings set value = '["whatsapp","sms"]' where key = 'code_channels';
select t.eq('e-mail coupé : plus de connexion par e-mail', format('select t.hook(%L, ''otp'')', :'e'), 'channel_unavailable');

-- 10 bis. Espace client ------------------------------------------------------------------------
set local role anon; select t.login(null);
select t.ok('visiteur : résumé de recherche', $q$select * from public.search_summary('GA', 'basket')$q$);
select t.ok('visiteur : liste des marchés', $q$select * from public.market_list('GA')$q$);
select t.deny('visiteur : pas de session', '42501', 'select public.my_session()');
select t.deny('visiteur : pas de contacts', '42501', 'select * from public.my_contacts()');
select t.deny('visiteur : pas d''export', '42501', 'select public.export_my_data()');
set local role authenticated; select t.login(:'e');
select t.deny('client : effacement des comptes fermés', '42501', 'select public.erase_closed_accounts()');
select t.eq('client : ne voit pas les contacts des autres', 'select count(*) from public.my_contacts()', '0');
select t.login(:'c');
select t.eq('client : retrouve son contact', 'select (count(*) > 0)::text from public.my_contacts()', 'true');
select t.eq('client : retrouve sa note', 'select max(rating) from public.my_contacts()', '4');
select t.eq('client : sa session porte son compte', $q$select public.my_session()->>'login'$q$, '+24100000001');
select t.eq('export : seulement ses données', $q$select (x->'compte'->>'telephone') || (x::text ~ '24100000002|24100000003')::text from public.export_my_data() x$q$, '24100000001false');
select t.eq('export : ses avis y sont', $q$select jsonb_array_length(public.export_my_data()->'avis')$q$, '1');
reset role;
select t.deny('état de produit inconnu refusé par la base', '23514', $q$update public.products set condition = 'comme neuf'$q$);
set local role authenticated; select t.login(:'w');
select t.deny('fermer un compte qui a une boutique', 'shop_open', 'select public.close_my_account()');
reset role;
insert into auth.users (id, email, email_confirmed_at, last_sign_in_at) values (:'n2', 'part@gapin.test', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), :'n2', now(), now());
insert into public.profiles (id, first_name, country_code, terms_version) values (:'n2', 'Part', 'GA', 'brouillon');
set local role authenticated; select t.login(:'n2');
-- Un jeton volé ou un téléphone resté ouvert ne suffit pas : il faut un code saisi depuis moins de 10 minutes
select t.aged(:'n2', 'otp', 601);
select t.deny('fermer son compte avec un code ancien', 'code_required', 'select public.close_my_account()');
select t.aged(:'n2', 'password', 0);
select t.deny('fermer son compte sans code', 'code_required', 'select public.close_my_account()');
select t.login(:'n2');
select t.ok('fermer son compte', 'select public.close_my_account()');
select t.deny('compte fermé : plus de contact', '.', format('select * from public.contact_seller(%L)', :'sw'));
select t.eq('compte fermé : session sans profil', $q$select public.my_session()->>'has_profile'$q$, 'false');
reset role;
select t.eq('compte fermé : sessions coupées', format('select count(*) from auth.sessions where user_id = %L', :'n2'), '0');
set local role service_role;
select t.eq('rien d''effacé avant 30 jours', 'select public.erase_closed_accounts()', '0');
set local role authenticated; select t.login(:'n2');
select t.eq('revenir annule la fermeture', 'select public.reopen_my_account()::text', 'true');
select t.eq('profil retrouvé', $q$select public.my_session()->>'has_profile'$q$, 'true');
reset role;
insert into auth.users (id, email) values (:'n3', 'parti3@gapin.test');
insert into public.profiles (id, first_name, country_code, terms_version, deleted_at)
  values (:'n3', 'Parti', 'GA', 'brouillon', now() - interval '31 days');
set local role authenticated; select t.login(:'n3');
select t.eq('après 30 jours, plus de retour', 'select public.reopen_my_account()::text', 'false');
set local role service_role;
select t.eq('effacement après 30 jours', 'select public.erase_closed_accounts()', '1');
reset role;
select t.eq('compte effacé pour de bon', format('select count(*) from auth.users where id = %L', :'n3'), '0');

-- 11. Départ d'un compte ------------------------------------------------------------------
select t.ok('effacement d''un client', format('delete from auth.users where id = %L', :'c'));
select t.eq('son avis reste, sans prénom', 'select count(*) from public.reviews where author_name is null', '1');
select t.ok('effacement d''un vendeur', format('delete from auth.users where id = %L', :'w'));
select t.eq('sa boutique ferme avec le compte', format('select (deleted_at is not null)::text from public.sellers where id = %L', :'sw'), 'true');
select t.eq('ses pièces ont une date de suppression', format('select count(*) from private.seller_identities where seller_id = %L and purge_after is null', :'sw'), '0');

-- 11 bis. Comptes d'essai : vendre avec un e-mail tant que les codes sont fermés ------------------
reset role;
\set essai '00000000-0000-4000-8000-0000000000e1'
insert into auth.users (id, email, email_confirmed_at, last_sign_in_at) values (:'essai', 'essai@gapin.test', now(), now());
insert into public.profiles (id, first_name, country_code, terms_version) values (:'essai', 'Essai', 'GA', 'brouillon');
select t.eq('liste vide par défaut', $q$select value::text from private.platform_settings where key = 'test_accounts'$q$, '[]');
update private.platform_settings set value = '["email"]' where key = 'code_channels';
set local role service_role;
\set shop_e 'select public.create_my_shop(''00000000-0000-4000-8000-0000000000e1'', ''00000000-0000-4000-8000-0000000000e2'', ''Essai'', ''GA'', null, null, decode(repeat(''b1'',40),''hex''), decode(repeat(''e7'',32),''hex''), null)'
select t.deny('e-mail hors liste : pas de boutique', 'phone_required', :'shop_e');
set local role authenticated; select t.login(:'essai');
select t.eq('hors liste', 'select public.my_test_account()::text', 'false');
select t.deny('s''inscrire soi-même sur la liste', '42501', $q$update private.platform_settings set value = '["essai@gapin.test"]' where key = 'test_accounts'$q$);
reset role;
update private.platform_settings set value = '["essai@gapin.test"]' where key = 'test_accounts';
select public.record_consent(:'essai', 'seller_rules', 'brouillon');
set local role authenticated; select t.login(:'essai');
select t.eq('compte d''essai reconnu', 'select public.my_test_account()::text', 'true');
set local role service_role;
select t.ok('compte d''essai : boutique ouverte', :'shop_e');
select t.ok('il peut demander la vérification', $q$update public.sellers set status = 'pending' where id = '00000000-0000-4000-8000-0000000000e2'$q$);
reset role;
update private.platform_settings set value = '["whatsapp","sms","email"]' where key = 'code_channels';
select t.eq('codes ouverts : la boutique d''essai repasse en brouillon', $q$select status from public.sellers where id = '00000000-0000-4000-8000-0000000000e2'$q$, 'draft');
set local role service_role;
select t.deny('et ne revient pas sans téléphone', 'phone_required', $q$update public.sellers set status = 'verified' where id = '00000000-0000-4000-8000-0000000000e2'$q$);
reset role;
update private.platform_settings set value = '[]' where key = 'test_accounts';

-- 11 ter. Versions des textes, durées d'effacement, export ----------------------------------
reset role;
insert into auth.users (id, email, email_confirmed_at, last_sign_in_at) values ('00000000-0000-4000-8000-0000000000f1', 'duree@gapin.test', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), '00000000-0000-4000-8000-0000000000f1', now(), now());
insert into public.profiles (id, first_name, country_code, terms_version) values ('00000000-0000-4000-8000-0000000000f1', 'Durée', 'GA', 'brouillon');
select t.eq('l''inscription entre au registre', $q$select count(*) from private.consents where user_id = '00000000-0000-4000-8000-0000000000f1' and kind = 'terms'$q$, '1');
set local role authenticated; select t.login('00000000-0000-4000-8000-0000000000f1');
select t.eq('rien à accepter', $q$select (public.my_session()->'to_accept')::text$q$, '[]');
reset role;
update private.platform_settings set value = '"v2"' where key = 'terms_version';
set local role authenticated; select t.login('00000000-0000-4000-8000-0000000000f1');
select t.eq('nouvelle version : à accepter de nouveau', $q$select (public.my_session()->'to_accept')::text$q$, '["terms"]');
set local role service_role; select t.login(null);
select t.ok('il accepte', $q$select public.record_consent('00000000-0000-4000-8000-0000000000f1', 'terms', 'v2')$q$);
reset role;
select t.eq('version et date gardées sur le profil', $q$select terms_version from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'$q$, 'v2');
select t.eq('les deux accords sont conservés', $q$select count(*) from private.consents where user_id = '00000000-0000-4000-8000-0000000000f1'$q$, '2');

insert into public.contacts (client_id, seller_id, created_at)
  select '00000000-0000-4000-8000-0000000000f1', id, d from public.sellers, unnest(array[now() - interval '13 months', now() - interval '11 months']) d
  where shop_name = 'Essai';
insert into public.reports (reporter_id, target_type, target_id, reason_id, comment, status, handled_at)
  select '00000000-0000-4000-8000-0000000000f1', 'seller', id, (select min(id) from public.report_reasons), 'mon numéro', 'closed', now() - interval '13 months'
  from public.sellers where shop_name = 'Essai';
insert into private.blacklist (kind, value_hmac, reason, created_by, created_at)
  values ('phone', decode(repeat('f1',32),'hex'), 'ancien', gen_random_uuid(), now() - interval '6 years'),
         ('phone', decode(repeat('f2',32),'hex'), 'récent', gen_random_uuid(), now() - interval '4 years');
set local role service_role;
select t.ok('ménage', 'select public.housekeeping()');
reset role;
select t.eq('contact de plus de 12 mois anonymisé, le récent reste', $q$select count(*) from public.contacts where client_id = '00000000-0000-4000-8000-0000000000f1'$q$, '1');
select t.eq('signalement clos depuis 12 mois : sans auteur ni commentaire', $q$select count(*) from public.reports where comment = 'mon numéro' or reporter_id = '00000000-0000-4000-8000-0000000000f1'$q$, '0');
select t.eq('banni depuis plus de 5 ans : effacé, l''autre reste', $q$select string_agg(reason, ',') from private.blacklist where value_hmac in (decode(repeat('f1',32),'hex'), decode(repeat('f2',32),'hex'))$q$, 'récent');
set local role authenticated; select t.login(:'essai');
select t.eq('export : la boutique y est', $q$select public.export_my_data()->'boutique'->>'nom'$q$, 'Essai');
select t.eq('export : les accords y sont', $q$select (jsonb_array_length(public.export_my_data()->'accords') > 0)::text$q$, 'true');

-- 11 bis. Photos sans usage : on n'efface que ce qui ne reviendra pas -----------------------
reset role; set local session_replication_role = replica;
insert into public.products (id, seller_id, category_id, title, status, deleted_at) select v.id::uuid, :'sw', :'cat', v.id, v.status, v.del
  from (values ('00000000-0000-4000-8000-0000000000a1', 'active', now() - interval '2 days'),
               ('00000000-0000-4000-8000-0000000000a2', 'active', now() - interval '1 hour'),
               ('00000000-0000-4000-8000-0000000000a3', 'removed', null),
               ('00000000-0000-4000-8000-0000000000a4', 'active', now() - interval '2 days')) v(id, status, del);
insert into public.product_images (product_id, storage_key, position)
  select ('00000000-0000-4000-8000-0000000000' || k)::uuid, '00000000-0000-4000-8000-0000000000aa/00000000-0000-4000-8000-0000000000aa/' || k || '.webp', 0 from unnest(array['a1','a2','a3','a4']) k;
insert into storage.objects (bucket_id, name, created_at)
  select 'products', '00000000-0000-4000-8000-0000000000aa/00000000-0000-4000-8000-0000000000aa/' || k || '.webp', now() - interval '2 days' from unnest(array['a1','a2','a3','a4','vieil-orphelin']) k;
insert into storage.objects (bucket_id, name) values ('products', '00000000-0000-4000-8000-0000000000aa/00000000-0000-4000-8000-0000000000aa/' || 'orphelin-recent.webp');
insert into public.reports (target_type, target_id, reason_id, country_code)
  select 'product', '00000000-0000-4000-8000-0000000000a4', (select min(id) from public.report_reasons), 'CI';
set local session_replication_role = origin;
create function t.due() returns text language sql as $$
  select string_agg(k, ',' order by k) from (select split_part(x, '/', 3) k from jsonb_array_elements_text(public.photos_to_purge() -> 'keys') x) y
  where k in ('a1.webp','a2.webp','a3.webp','a4.webp','vieil-orphelin.webp','orphelin-recent.webp') $$;
grant execute on function t.due() to service_role;
set local role service_role; select t.login(null);
select t.eq('à effacer : produit supprimé et vieil orphelin seulement', 'select t.due()', 'a1.webp,vieil-orphelin.webp');
select public.photos_purged((select array_agg('00000000-0000-4000-8000-0000000000aa/00000000-0000-4000-8000-0000000000aa/' || k || '.webp') from unnest(array['a1','a2','a3','a4']) k));
reset role;
select t.eq('seules les lignes mortes disparaissent', $q$select string_agg(split_part(storage_key, '/', 3), ',' order by storage_key) from public.product_images where storage_key ~ '/a[1-4][.]webp$'$q$, 'a2.webp,a3.webp,a4.webp');
update public.sellers set status = 'suspended' where id = :'sw';
set local role service_role;
select t.eq('boutique suspendue : photos gardées', $q$select (t.due() !~ 'a[23]')::text$q$, 'true');
reset role; update public.reports set status = 'closed' where target_id = '00000000-0000-4000-8000-0000000000a4';
set local role service_role;
select t.eq('signalement clos : la photo peut partir', $q$select (t.due() ~ 'a4')::text$q$, 'true');
reset role; update public.sellers set deleted_at = now() - interval '2 days' where id = :'sw';
set local role service_role;
select t.eq('boutique supprimée : toutes ses photos', $q$select (t.due() ~ 'a2.webp,a3.webp,a4.webp')::text$q$, 'true');
reset role; set local session_replication_role = replica;
insert into storage.objects (bucket_id, name, created_at) select 'products', 'x' || i, now() - interval '2 days' from generate_series(1, 30) i;
set local session_replication_role = origin;
set local role service_role;
select t.eq('frein : trop d''orphelins, aucun n''est effacé', $q$select (public.photos_to_purge() ->> 'blocked') || ' ' || (t.due() !~ 'orphelin')::text$q$, '32 true');
set local role authenticated; select t.login(:'e');
select t.deny('liste des photos à effacer', '42501', 'select public.photos_to_purge()');
select t.deny('effacer des lignes de photos', '42501', $q$select public.photos_purged(array['a2.webp'])$q$);
reset role;

-- 11 quater. Boutique fermée : ses coordonnées sont effacées, au bon moment seulement ----------
reset role; set local session_replication_role = replica;
insert into auth.users (id, email) select ('00000000-0000-4000-8000-0000000000c' || i)::uuid, 'ferme' || i || '@gapin.test' from generate_series(1, 4) i;
insert into public.sellers (id, shop_name, slug, country_code, status)
  select ('00000000-0000-4000-8000-0000000000d' || i)::uuid, 'Fermee ' || i, 'fermee-' || i, 'GA', case i when 4 then 'banned' else 'verified' end from generate_series(1, 4) i;
insert into private.seller_private (seller_id, user_id, whatsapp_enc, address_enc, location_enc)
  select ('00000000-0000-4000-8000-0000000000d' || i)::uuid, ('00000000-0000-4000-8000-0000000000c' || i)::uuid,
    decode(repeat('aa',40),'hex'), decode(repeat('bb',40),'hex'), decode(repeat('cc',40),'hex') from generate_series(1, 4) i;
set local session_replication_role = origin;
-- 1, 2 et 3 sont fermées ; 4 est seulement bannie
update private.seller_private set user_id = null where seller_id in (
  '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d3');
create function t.kept() returns text language sql security definer as $$
  select coalesce(string_agg(right(seller_id::text, 1), ',' order by seller_id), '') from private.seller_private
  where seller_id::text ~ '0000000000d[1-4]$' and whatsapp_enc is not null and address_enc is not null and location_enc is not null $$;
grant execute on function t.kept() to public;
set local role authenticated; select t.login(:'e');
select t.deny('effacer les coordonnées soi-même', '42501', 'select private.erase_closed_shop_contacts()');
set local role service_role; select t.login(null);
select t.ok('passage quotidien', 'select public.erase_closed_accounts()');
select t.eq('fermées du jour : gardées', 'select t.kept()', '1,2,3,4');
reset role;
update public.sellers set deleted_at = now() - interval '91 days' where id::text ~ '0000000000d[13]$';
insert into public.reports (reporter_id, target_type, target_id, reason_id, status)
  select :'e', 'seller', '00000000-0000-4000-8000-0000000000d3', min(id), 'open' from public.report_reasons;
set local role service_role;
select t.ok('passage après 90 jours', 'select public.erase_closed_accounts()');
select t.eq('90 jours : effacée ; signalée, récente et bannie gardées', 'select t.kept()', '2,3,4');
reset role;
delete from auth.users where id = '00000000-0000-4000-8000-0000000000c2';
update public.reports set status = 'closed' where target_id = '00000000-0000-4000-8000-0000000000d3';
set local role service_role;
select t.ok('passage après effacement du compte', 'select public.erase_closed_accounts()');
select t.eq('compte effacé ou signalement clos : effacées, la bannie reste', 'select t.kept()', '4');
reset role;

-- 12. Contrôles généraux --------------------------------------------------------------------
set local role authenticated; select t.login(:'e');
select t.deny('liste de purge', '42501', 'select * from public.identities_to_purge()');
select t.deny('ménage', '42501', 'select public.housekeeping()');
select t.deny('demander un code sans le serveur', '42501', $q$select public.begin_code('x', null, 'email')$q$);
reset role;
select t.eq('aucun numéro, adresse ou GPS en clair côté privé', $q$select count(*) from information_schema.columns where table_schema='private' and column_name in ('whatsapp_number','phone','address','lat','lng','id_number')$q$, '0');
select t.eq('toutes les tables sont verrouillées', $q$select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind='r' and not c.relrowsecurity$q$, '0');
select t.eq('37 tables du cahier + compteurs + accords', $q$select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind='r'$q$, '39');
select t.eq('aucune fonction privilégiée exposée', $q$select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef$q$, '0');
select t.eq('aucune fonction ouverte au public par défaut', $q$select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0)$q$, '0');
rollback;
\o
\echo FIN DES TESTS
