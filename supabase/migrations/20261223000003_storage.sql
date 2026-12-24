-- Pièces d'identité : bucket privé, AUCUNE politique pour anon/authenticated.
-- Seul le serveur (clé service_role) y écrit et y lit ; les fichiers sont déjà chiffrés par le serveur.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('identities', 'identities', false, 5242880, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
