-- Gapin, lot 1 : données de référence, nécessaires aussi en production.
insert into public.countries (code, name, currency, phone_prefix, languages, status, opened_at) values
  ('GA', 'Gabon',         'XAF', '+241', '{fr}',    'open', current_date),
  ('CI', 'Côte d’Ivoire', 'XOF', '+225', '{fr}',    'preparing', null),
  ('CM', 'Cameroun',      'XAF', '+237', '{fr,en}', 'preparing', null),
  ('NG', 'Nigeria',       'NGN', '+234', '{en}',    'preparing', null)
on conflict (code) do nothing;
insert into public.cities (id, country_code, name) values
  ('10000000-0000-0000-0000-000000000001', 'GA', 'Libreville'), ('10000000-0000-0000-0000-000000000002', 'GA', 'Owendo'),
  ('10000000-0000-0000-0000-000000000003', 'GA', 'Akanda')
on conflict do nothing;
insert into public.markets (city_id, name, slug)
select c.id, v.name, v.slug from (values
  ('Libreville', 'Mont-Bouët', 'mont-bouet'), ('Libreville', 'Nkembo', 'nkembo'), ('Libreville', 'Akébé', 'akebe'),
  ('Libreville', 'Oloumi', 'oloumi'), ('Owendo', 'PK8', 'pk8'), ('Akanda', 'Marché d’Akanda', 'akanda')
) v(city, name, slug) join public.cities c on c.name = v.city and c.country_code = 'GA'
on conflict (slug) do nothing;
insert into public.categories (name, slug, position) values
  ('Vêtements femme', 'vetements-femme', 1), ('Vêtements homme', 'vetements-homme', 2), ('Enfants', 'enfants', 3),
  ('Chaussures', 'chaussures', 4), ('Sacs et accessoires', 'sacs-accessoires', 5),
  ('Pagnes et tissus', 'pagnes-tissus', 6), ('Beauté', 'beaute', 7)
on conflict (slug) do nothing;
insert into public.report_reasons (label, severity)
select * from (values ('Arnaque', 3::smallint), ('Faux produit', 2::smallint), ('Prix trompeur', 1::smallint),
  ('Comportement', 2::smallint), ('Contenu interdit', 3::smallint)) v(l, s)
where not exists (select 1 from public.report_reasons);
