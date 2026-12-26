"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const EVERY = 30_000;
const AWAY = 60_000; // en dessous, rien n'a eu le temps de changer (le catalogue est gardé une minute)

/**
 * Met la page à jour sans la recharger ; `router.refresh` garde la saisie et le défilement.
 * Avec `url` : une petite demande toutes les 30 secondes, page relue seulement si la réponse change.
 * Sans `url` : page relue au retour sur l'onglet, après une minute d'absence. Jamais de liste qui bouge
 * pendant la lecture, et rien quand l'onglet est masqué (données mobiles).
 * `unlessUrl` : adresses à ne pas relire (un affichage laisse une trace).
 */
export function AutoRefresh({ url, unlessUrl }: { url?: string; unlessUrl?: string }) {
  const router = useRouter();
  const seen = useRef<string | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let hidden: number | null = document.visibilityState === "hidden" ? Date.now() : null;
    let busy = false;
    const allowed = () => !unlessUrl || !new RegExp(unlessUrl).test(location.search);
    // Toujours vérifier que le serveur répond : relire hors ligne remplacerait la page par une erreur
    const ask = (path: string, method = "GET") =>
      fetch(path, { method, cache: "no-store", signal: stop.signal }).catch(() => null);

    async function watch() {
      clearTimeout(timer);
      if (document.visibilityState !== "visible" || busy || !url) return; // le retour relancera
      busy = true;
      const response = await ask(url);
      const next = response?.ok ? ((await response.json()).stamp as string) : null;
      busy = false;
      if (stop.signal.aborted) return;
      if (next !== null) {
        // La première réponse sert de repère : la page vient d'être lue
        if (seen.current !== null && next !== seen.current && allowed()) router.refresh();
        seen.current = next;
      }
      clearTimeout(timer);
      timer = setTimeout(watch, EVERY);
    }

    async function back() {
      if (document.visibilityState === "hidden") {
        hidden ??= Date.now();
        return;
      }
      const away = hidden === null ? 0 : Date.now() - hidden;
      hidden = null;
      if (url) return void watch();
      if (away < AWAY || !allowed()) return;
      if ((await ask("/api/ping", "HEAD"))?.ok) router.refresh();
    }

    document.addEventListener("visibilitychange", back, { signal: stop.signal });
    if (url) {
      window.addEventListener("online", watch, { signal: stop.signal });
      void watch();
    }
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [router, url, unlessUrl]);
  return null;
}
