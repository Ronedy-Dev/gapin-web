"use client";

import { useEffect } from "react";
import { useSession } from "./providers";

/*
 * Vues comptées par lots : une fiche ou une boutique compte une fois par jour et par navigateur,
 * jamais pour son propre vendeur. L'envoi part après quelques secondes ou quand la page est quittée.
 */
type Kind = "products" | "shops";
const SEEN = "gapin_vues";
const DELAY = 5000;
const queue: Record<Kind, Set<string>> = { products: new Set(), shops: new Set() };
let timer: number | undefined;
let listening = false;

function seenToday(): { day: string; ids: string[] } {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const saved = JSON.parse(localStorage.getItem(SEEN) ?? "null");
    if (saved?.day === day && Array.isArray(saved.ids)) return saved;
  } catch {
    // stockage refusé ou illisible : on compte sans mémoire
  }
  return { day, ids: [] };
}

function send() {
  window.clearTimeout(timer);
  if (!queue.products.size && !queue.shops.size) return;
  const body = JSON.stringify({ products: [...queue.products].slice(0, 20), shops: [...queue.shops].slice(0, 20) });
  queue.products.clear();
  queue.shops.clear();
  fetch("/api/views", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

function count(kind: Kind, id: string) {
  const seen = seenToday();
  if (seen.ids.includes(id)) return;
  try {
    localStorage.setItem(SEEN, JSON.stringify({ day: seen.day, ids: [...seen.ids, id].slice(-200) }));
  } catch {
    // voir plus haut
  }
  queue[kind].add(id);
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && send());
  }
  window.clearTimeout(timer);
  timer = window.setTimeout(send, DELAY);
}

/** À placer dans un <Suspense> : attend de savoir qui est connecté. */
export function TrackView({ kind, id, shopSlug }: { kind: Kind; id: string; shopSlug: string }) {
  const session = useSession();
  const own = session?.shop?.slug === shopSlug;
  useEffect(() => {
    if (!own) count(kind, id);
  }, [kind, id, own]);
  return null;
}
