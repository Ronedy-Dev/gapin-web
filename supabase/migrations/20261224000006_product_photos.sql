-- Photos des produits. Bucket public (le catalogue est public par nature), mais AUCUNE politique d'écriture :
-- seul le serveur (clé service_role) y dépose des fichiers, après les avoir ré-encodés (métadonnées GPS supprimées).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 1048576, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Un vendeur écrit lui-même la ligne (dans son dossier) : le chemin doit rester un simple nom de fichier,
-- sans « .. » qui ferait pointer l'adresse ailleurs.
alter table public.product_images add constraint product_images_key_format
  check (storage_key ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]+\.webp$') not valid;
