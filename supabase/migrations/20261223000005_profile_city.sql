-- La ville d'un profil doit appartenir au pays du profil (contrôlé par la base, pas seulement par l'écran)
alter table public.cities add constraint cities_id_country_key unique (id, country_code);
-- Une seule relation profil → ville, sinon l'API ne sait pas laquelle suivre
alter table public.profiles drop constraint profiles_city_id_fkey;
alter table public.profiles add constraint profiles_city_needs_country check (city_id is null or country_code is not null);
alter table public.profiles add constraint profiles_city_in_country
  foreign key (city_id, country_code) references public.cities (id, country_code);
