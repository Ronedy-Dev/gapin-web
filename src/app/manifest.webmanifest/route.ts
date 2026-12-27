import { t } from "@/i18n";

/*
 * Carte d'identité de l'application installée. Une route plutôt que `app/manifest.ts` : ce fichier-là
 * serait annoncé sur toutes les pages, back-office compris, qui ne doit pas s'installer.
 */
const icon = (size: number, purpose: "any" | "maskable") => ({
  src: `/icons/icon-${size}.png`,
  sizes: `${size}x${size}`,
  type: "image/png",
  // Le symbole tient dans la zone sûre d'une icône « maskable » : le même fichier sert aux deux usages
  purpose,
});

export const GET = () =>
  Response.json(
    {
      id: "/",
      name: "Gapin",
      short_name: "Gapin",
      description: t.pwa.description,
      lang: "fr",
      dir: "ltr",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#ffffff",
      categories: ["shopping"],
      icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
