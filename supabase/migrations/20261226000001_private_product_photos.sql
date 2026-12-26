-- Les photos des produits ne sont plus lisibles par leur adresse de stockage : le site les envoie lui-même
-- (route /photos) après avoir vérifié que le demandeur voit le produit. Aucune politique de lecture n'est ajoutée :
-- seul le serveur (clé service_role) lit les fichiers.
update storage.buckets set public = false where id = 'products';

-- La route cherche une photo par son nom de fichier
create index product_images_storage_key on public.product_images (storage_key);
