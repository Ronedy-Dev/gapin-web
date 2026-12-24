import { fr } from "./fr";

export type Messages = typeof fr;
/**
 * Le français est la seule langue ouverte au lancement. Pour en ajouter une : créer `en.ts` avec
 * `export const en: Messages = { … }` (TypeScript signale tout texte oublié), puis choisir ici selon le cookie de langue.
 */
export const t: Messages = fr;
export const LANGUAGES = [
  { code: "fr", name: "Français", open: true },
  { code: "en", name: "English", open: false },
  { code: "pt", name: "Português", open: false },
] as const;
export const errorText = (code: string | undefined) => t.errors[code ?? "other"] ?? t.errors.other;
