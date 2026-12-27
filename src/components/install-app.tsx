"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { btn } from "./ui";

// Proposition d'installation de Chrome, Edge et des navigateurs Android (absente de Safari et Firefox)
type Prompt = Event & { prompt: () => Promise<unknown> };

let prompt: Prompt | null = null;
const listeners = new Set<() => void>();
function set(next: Prompt | null) {
  prompt = next;
  listeners.forEach((listener) => listener());
}
// Écouté dès le chargement du code : l'événement peut arriver avant l'affichage des composants
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // notre bouton remplace le bandeau du navigateur
    set(event as Prompt);
  });
  window.addEventListener("appinstalled", () => set(null));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** iPhone et iPad : aucune proposition automatique, il faut passer par le menu Partager. */
const onIos = () => "standalone" in navigator && !navigator.standalone;

/** `null` : rien à proposer (déjà installée, navigateur incapable, ou pas encore connu). */
function useInstall() {
  const ready = useSyncExternalStore(
    subscribe,
    () => prompt,
    () => null,
  );
  const ios = useSyncExternalStore(subscribe, onIos, () => false);
  if (ready)
    return {
      ios: false,
      install: async () => {
        await ready.prompt();
        set(null); // utilisable une seule fois
      },
    };
  return ios ? { ios: true, install: null } : null;
}

/** Toujours au pied de page : le moyen d'installer quand on le décide. */
export function InstallLink() {
  const app = useInstall();
  const [help, setHelp] = useState(false);
  if (!app) return null;
  return (
    <div>
      <button
        type="button"
        onClick={() => (app.install ? void app.install() : setHelp(!help))}
        aria-expanded={app.ios ? help : undefined}
        className="inline-flex min-h-10 items-center text-sm font-semibold text-white underline underline-offset-4"
      >
        {t.pwa.install}
      </button>
      {app.ios && help && <p className="text-sm leading-relaxed">{t.pwa.ios}</p>}
    </div>
  );
}

const LATER = "gapin-installer-plus-tard";
const DAYS_60 = 60 * 24 * 3600_000;
const dismissed = () => {
  try {
    return Date.now() - Number(localStorage.getItem(LATER)) < DAYS_60;
  } catch {
    return false; // stockage refusé (navigation privée)
  }
};

/** Posée sur l'accueil seulement : une carte discrète, et plus rien pendant 60 jours après « Plus tard ». */
export function InstallCard() {
  const app = useInstall();
  const [closed, setClosed] = useState(false);
  if (!app || closed || dismissed()) return null;
  const later = () => {
    try {
      localStorage.setItem(LATER, String(Date.now()));
    } catch {}
    setClosed(true);
  };
  return (
    <aside
      aria-label={t.pwa.install}
      className="apparait fixed inset-x-3 bottom-3 z-20 mx-auto max-w-[420px] rounded-2xl border border-trait bg-white p-4 shadow-lg [@media(max-height:500px)]:hidden"
    >
      <p className="font-titre font-semibold">{t.pwa.install}</p>
      <p className="mt-1 text-sm leading-normal text-ardoise">{app.ios ? t.pwa.ios : t.pwa.why}</p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={later} className={btn.outline}>
          {app.ios ? t.close : t.pwa.later}
        </button>
        {app.install && (
          <button
            type="button"
            onClick={() => {
              later();
              void app.install();
            }}
            className={btn.navy}
          >
            {t.pwa.confirm}
          </button>
        )}
      </div>
    </aside>
  );
}

/** Active le service worker en ligne. `NEXT_PUBLIC_PWA=off` le retire des appareils et vide son stockage. */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    if (process.env.NEXT_PUBLIC_PWA === "off") {
      void navigator.serviceWorker.getRegistrations().then((list) => list.forEach((r) => r.unregister()));
      void caches.keys().then((names) => names.forEach((name) => caches.delete(name)));
      return;
    }
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
