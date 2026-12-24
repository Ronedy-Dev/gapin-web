-- Base locale seulement : `supabase db push` n'envoie pas ce fichier.
-- Les données de référence sont dans la migration 20261224000004.
-- Les boutiques fictives se créent avec `npm run demo` : leurs numéros doivent être chiffrés par le serveur.
update private.platform_settings set value = '["whatsapp", "sms", "email"]' where key = 'code_channels';
