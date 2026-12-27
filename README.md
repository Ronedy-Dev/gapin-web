# Gapin

Met en relation les clients avec les vendeurs des grands marchés africains. Next.js 16 + Supabase.
Le web, Android et iOS partagent la même base et les mêmes règles.

## Prérequis

Node.js 22.12 ou plus récent, Docker Desktop, Git. Pour les tests de parcours : `psql`.

## Démarrer

```sh
npm install
npm run keys        # ajoute à .env.local les clés manquantes, sans toucher aux autres
npm run db:start    # base locale
npm run db:reset    # applique toutes les migrations
npm run db:status   # copier l'adresse et les clés « publishable » et « secret » dans .env.local
npm run demo        # 4 boutiques fictives
npm run dev         # http://localhost:3000
```

**Se connecter en local :** aucun message ne part. Le code WhatsApp ou SMS s'affiche dans le terminal de `npm run dev` ;
l'e-mail arrive dans la boîte de test http://localhost:54324.

## Commandes

| Commande           | Rôle                                                                 |
| ------------------ | -------------------------------------------------------------------- |
| `npm run check`    | lint, types, tests unitaires                                         |
| `npm run test:db`  | attaques contre la base locale, annulées à la fin                    |
| `npm run test:e2e` | parcours complet : lance le site construit (`npm run build` d'abord) |
| `npm run db:types` | régénère les types après une migration                               |

## Codes de connexion

1. Le formulaire appelle notre serveur : anti-robot, pays ouvert, limites (5 codes par heure et par numéro, 8 essais par quart d'heure).
2. Supabase crée le code et appelle `/api/hooks/send-sms`, qui l'envoie par WhatsApp, puis par SMS si WhatsApp échoue.
3. Un code demandé directement à Supabase n'est jamais envoyé.

**Activer ou couper une voie :** réglage `code_channels` de la base, par exemple `["whatsapp", "sms"]`. L'effet est immédiat pour le
web, Android et iOS. Une base neuve démarre avec `["email"]`. Un vendeur doit toujours vérifier son téléphone avant d'ouvrir sa boutique.

```sql
update private.platform_settings set value = '["whatsapp", "sms", "email"]' where key = 'code_channels';
```

**Applis Android et iOS :** il leur faudra une route qui demande un code par notre serveur. Elle s'écrira avec leur développement,
car leur contrôle anti-robot est différent.

## Espace client

- Pages dans `src/app/(site)` et `src/app/bienvenue` ; textes dans `src/i18n/fr.ts`. Une langue de plus = un fichier de plus.
- Adresses : `/`, `/recherche`, `/p/<produit>`, `/b/<boutique>`, `/mon-espace`, `/connexion`, `/bienvenue`, `/infos/<sujet>`.
- Les pages publiques gardent leurs données 60 secondes : un produit modifié s'affiche au plus tard une minute après.
- Le numéro d'un vendeur n'est jamais dans une page : il n'est donné qu'au clic, à un compte vérifié, et le contact est compté.
- Pour Android et iOS, les mêmes fonctions de base : `search_products`, `search_summary`, `market_list`, `my_session`, `my_contacts`,
  `create_review`, `create_report`, `export_my_data`, `close_my_account`.
- Les photos s'affichent par `/photos/…`, qui applique les mêmes droits que la fiche produit.
- Entre 24 et 72 heures après un contact, le client reçoit une invitation à noter (notification seule, une par produit,
  trois au plus par jour), créée par le passage quotidien de `/api/cron/purge`. L'en-tête affiche les non lues de l'espace.

## Espace vendeur

- Adresses : `/vendre` (ouvrir sa boutique), `/ma-boutique` (tableau de bord), `/ma-boutique/verification`, `/ma-boutique/profil`, `/ma-boutique/produits`.
- Il faut un numéro de téléphone vérifié. Un compte ouvert par e-mail l’ajoute depuis `/vendre` ou Mon espace > Réglages (mêmes limites et anti-robot que la connexion). Un numéro déjà lié à un autre compte est refusé.
- Tant que seule la voie `email` est active, `/vendre` annonce une ouverture prochaine, sauf pour les comptes d'essai.

### Comptes d'essai (avant WhatsApp et SMS)

Un compte e-mail inscrit dans le réglage `test_accounts` peut ouvrir une boutique sans numéro vérifié et envoyer des **images
fictives** comme pièce, sans ouvrir `IDENTITY_UPLOAD`. Dans Supabase > SQL Editor (adresses en minuscules) :

```sql
update private.platform_settings set value = '["vendeur.essai@exemple.com"]' where key = 'test_accounts';
```

- Utiliser une autre adresse que celle de l'équipe : on ne valide pas sa propre boutique.
- Une boutique d'essai validée dans `/equipe` est **visible du public**.
- Ouvrir `sms` ou `whatsapp`, ou vider la liste (`'[]'`), remet en brouillon les boutiques sans numéro vérifié.
- **Pièces d'identité : envoi fermé en ligne** tant que les textes légaux et le test d'intrusion ne sont pas faits. Pour l'ouvrir : variable `IDENTITY_UPLOAD=on` chez l'hébergeur. En local, toujours ouvert.
- Statistiques (7 ou 30 jours) : une fiche ou une boutique compte une vue par jour et par navigateur, jamais pour son vendeur ; les vues partent par lots vers `/api/views` (limite par adresse si `TRUSTED_IP_HEADER` est réglé, sinon limite globale). Ce sont des ordres de grandeur, pas une mesure infalsifiable.
- Adresse exacte et position GPS (`/ma-boutique/profil`) : chiffrées par le serveur, jamais publiques. L’équipe ayant le droit `validate` les affiche sur la fiche de la boutique, avec trace au journal.
- Boutique fermée définitivement : WhatsApp, adresse et position sont effacés 90 jours après (plus tôt si l’ancien propriétaire efface son compte), jamais tant qu’un signalement reste ouvert. Suspension et bannissement n’effacent rien.
- Avis (`/ma-boutique/avis`) : une réponse publique par avis, signalement d’un avis abusif. Les notifications se lisent dans `/ma-boutique/notifications` (boutique) et Mon espace (client).
- Photos des produits : réduites dans le navigateur, ré-encodées par le serveur, rangées dans le bucket privé `products`. Seul le site les envoie, après vérification : boutique fermée ou suspendue, produit retiré, le lien cesse de répondre en 5 minutes environ.

## Espaces client et vendeur

Un seul compte, deux espaces étanches. L’espace est déduit du compte à la connexion (avec boutique : vendeur ; sinon : client), scellé dans un cookie chiffré lié à la session, et vérifié par le serveur (pages, actions, routes appelées par cookie). Une fois connecté, on passe d’un espace à l’autre sans nouveau code (action serveur, jamais un lien). Sans ce cookie, un compte avec boutique est côté vendeur.

`/ma-boutique/apercu` montre la boutique comme un client la voit, même avant vérification, à son seul propriétaire.

Limite : les appels avec jeton `Bearer` (futures applis mobiles) ne sont pas concernés.

Actions sensibles : supprimer son compte ou changer le numéro WhatsApp d’une boutique demande un nouveau code, envoyé au contact de connexion du compte (`src/server/confirm.ts`), y compris par l’API. Pour la suppression, la base exige en plus un code de moins de 10 minutes.

## Mise à jour automatique

`src/components/auto-refresh.tsx`, sans rechargement ni perte de saisie :

- « Ma boutique », « Mon espace », files et fiches du back-office : un repère est demandé toutes les 30 secondes (`/api/me/state`, `/equipe/etat`), la page n’est relue que s’il change.
- Pages publiques : relues au retour sur l’onglet, après une minute d’absence (le catalogue est gardé une minute en cache).
- Rien quand l’onglet est masqué. Une fiche du back-office qui affiche une pièce ou une adresse n’est jamais relue : chaque affichage est tracé.

## Application installable (PWA)

- `/manifest.webmanifest` (annoncé sur le site, pas sur `/equipe`), icônes dans `public/icons`, tirées de `src/app/icon.png`.
- Installation : bouton au pied de page, carte sur l'accueil (masquée 60 jours après « Plus tard »). Sur iPhone, le texte explique le menu Partager.
- `public/sw.js` ne garde que `/hors-ligne` et le logo. **Ne jamais y mettre en cache des pages, des réponses d'API ou des photos** (téléphones partagés, boutiques fermées).
- Coupure d'urgence : variable `NEXT_PUBLIC_PWA=off` chez l'hébergeur, puis redéployer.

## Équipe et droits

- 15 droits, des rôles à cocher, et des pays par membre. Tout est vérifié dans la base, jamais seulement à l'écran.
- Accès : mot de passe, double authentification, session de 12 heures. Appeler `staff_context()` à chaque page du back-office.
- Back-office : `/equipe`. Il a sa propre session (cookie `gapin-equipe`, envoyé sous `/equipe` seulement) et sa règle de sécurité stricte.
- Aujourd'hui : file des boutiques à vérifier et recherche d'une boutique par nom, sanctions sur la fiche (avertir, suspendre, bannir, rétablir), signalements (`/equipe/signalements`), membres de l'équipe (`/equipe/membres`), appareils d'authentification (`/equipe/securite`), statistiques (`/equipe/statistiques`, droit `dashboard` ou `stats`), rôles (`/equipe/roles`) et réglages (`/equipe/reglages`) réservés au super admin.
- Réglages : seuls ceux qui ont un effet sont proposés (voies des codes, comptes d'essai, effacement des pièces, versions des accords). `IDENTITY_UPLOAD` reste hors du back-office. Le mode maintenance existe en base mais le site ne l'applique pas encore.
- Signalements : un bloc par produit, avis ou boutique visé, les plus graves d'abord (200 signalements ouverts au plus à l'écran). Rétablir une boutique dont la pièce n'a jamais été approuvée la remet « en attente », pas « vérifiée ».
- Inviter un membre : le back-office affiche un lien à usage unique à lui transmettre ; il choisit son mot de passe, se connecte et
  active la double authentification. Aucun e-mail ne part. La première connexion doit avoir lieu dans les 30 minutes.

### Créer le premier super admin (une seule fois)

1. Supabase > Authentication > Users > **Add user** : une adresse réservée à l'équipe (différente de votre compte client),
   un mot de passe long, **Auto Confirm User** coché.
2. Supabase > SQL Editor, avec la même adresse :
   ```sql
   select private.create_first_admin((select id from auth.users where email = 'adresse@exemple.com'), 'Votre nom');
   ```
3. Ouvrir `/equipe` **tout de suite** et activer la double authentification : tant qu'elle ne l'est pas, le mot de passe suffit
   pour l'activer à votre place.

### Mot de passe oublié

`/equipe/connexion` > « Mot de passe oublié ? » : code reçu par e-mail, puis code de l'application, puis nouveau mot de passe.
Ni l'un ni l'autre ne suffit seul. Les autres sessions sont fermées et le changement est au journal (migration 8).

En ligne, une fois : Supabase > Authentication > Emails > Templates > **Reset password**, objet `Mot de passe Gapin`,
contenu de `supabase/templates/recovery.html` (sans ce réglage, l'e-mail ne contient pas de code).

### Téléphone perdu

1. **Avant** que cela arrive : `/equipe/securite` > ajouter un second appareil.
2. Un autre membre ayant le droit `team` : `/equipe/membres` > Gérer > **Réinitialiser l'accès**, puis vous transmettre le lien.
3. En dernier recours (seul super admin, un seul appareil), dans Supabase > SQL Editor, puis se reconnecter aussitôt :
   ```sql
   delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'adresse@exemple.com');
   ```

## API serveur

Cookie de session (web, même origine obligatoire) ou `Authorization: Bearer <jeton>` (mobile).

| Route                                         | Rôle                                                               |
| --------------------------------------------- | ------------------------------------------------------------------ |
| `POST /api/shops`                             | créer sa boutique (profil et téléphone vérifiés)                   |
| `PATCH /api/shops/me`                         | changer nom, marché ou WhatsApp (revérification)                   |
| `POST /api/shops/me/identity`                 | envoyer la pièce (`idType`, `idNumber`, `front`, `back`, `selfie`) |
| `POST /api/contact`                           | obtenir le lien WhatsApp d'un vendeur                              |
| `GET /api/admin/identities/:sellerId[/:side]` | consulter une pièce (droit `ids`, dans son pays)                   |
| `POST /api/admin/sellers/:sellerId/decision`  | valider, refuser, redemander, avertir, suspendre, bannir, rétablir |
| `GET /api/moi/export`                         | télécharger ses données (compte connecté)                          |
| `GET /api/cron/purge`                         | ménage et invitations à noter, chaque jour, avec `CRON_SECRET`     |

L'envoi d'une pièce est limité à 4,4 Mo : l'application compresse les photos avant.

## Règles

- Ne jamais ajouter `private` aux schémas exposés.
- Toute évolution de la base = nouvelle migration. Ne jamais modifier une migration déjà appliquée.
- Secrets dans `.env.local` uniquement, jamais dans Git ni dans une variable `NEXT_PUBLIC_`.
- `supabase/config.jsonc` ne règle que la base locale : **ne jamais lancer `supabase config push`**.

## Avant la mise en ligne

1. **Supabase :** hook « Send SMS » vers `https://<domaine>/api/hooks/send-sms` avec `SEND_SMS_HOOK_SECRET`, hook « Custom Access Token » vers
   `private.access_token_hook`, CAPTCHA Turnstile activé, codes valables 600 secondes, connexion anonyme coupée, serveur e-mail à soi.
2. **Turnstile :** les deux clés. Sans elles, le site en ligne refuse d'envoyer un code.
3. **WhatsApp et Twilio :** identifiants dans l'hébergeur ; limiter les pays autorisés chez Twilio.
4. **Clés de chiffrement** propres à la production, avec une copie hors ligne. Les perdre, c'est perdre les numéros et les pièces.
5. **`NEXT_PUBLIC_SITE_URL`** : l'adresse publique, pour les liens partagés.
6. **`TRUSTED_IP_HEADER`** selon l'hébergeur, et le transfert d'adresse IP dans Supabase.
7. **Textes légaux :** les écrire dans `src/i18n/infos.fr.ts`, puis mettre leur version dans le réglage `terms_version` (aujourd'hui « brouillon »).
8. **Test d'intrusion** par un tiers et avis du Security Advisor de Supabase.
