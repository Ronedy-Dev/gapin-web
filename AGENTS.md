<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Gapin : règles de développement

- **Interface (HTML, CSS, JavaScript navigateur)** : consulter d'abord Modern Web Guidance, version figée dans le projet :
  `npx --no-install modern-web-guidance search "<requête en anglais>"` puis `... retrieve "<id>"`.
  Ne jamais utiliser `@latest`. La télémétrie est coupée par `.mwgrc`.
- **Base et serveur** : hors du périmètre de ce skill. Toute écriture sensible passe par une fonction SQL contrôlée ;
  toute donnée chiffrée passe par `src/server`. Ajouter un test d'attaque pour chaque nouveau droit.
