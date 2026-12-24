"use client";

import { createContext, Suspense, use, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { t } from "@/i18n";
import type { Space } from "@/lib/space";
import type { Session } from "@/server/session";
import type { LoginOptions } from "./login-flow";

// Chargée seulement à l'ouverture : la page reste légère
const LoginDialog = dynamic(() => import("./login-dialog"));

export type Purpose = { kind: "login"; space?: Space } | { kind: "contact"; ready: React.ReactNode };
type App = {
  session: Promise<Session | null>;
  toast: (text: string) => void;
  openLogin: (purpose?: Purpose) => void;
  closeLogin: () => void;
};
const Context = createContext<App | null>(null);
export function useApp() {
  const app = use(Context);
  if (!app) throw new Error("missing_providers");
  return app;
}
/** À lire dans un <Suspense> : la page s'affiche avant de savoir qui est connecté. */
export const useSession = () => use(useApp().session);

export function Providers({
  session,
  login,
  children,
}: {
  session: Promise<Session | null>;
  login: Promise<LoginOptions>;
  children: React.ReactNode;
}) {
  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [used, setUsed] = useState(false);
  const [message, setMessage] = useState("");
  const openLogin = useCallback((p: Purpose = { kind: "login", space: "client" }) => {
    setUsed(true);
    setPurpose(p);
  }, []);
  const closeLogin = useCallback(() => setPurpose(null), []);
  const app = useMemo(() => ({ session, toast: setMessage, openLogin, closeLogin }), [session, openLogin, closeLogin]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 7000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <Context value={app}>
      {children}
      {used && (
        <Suspense>
          <LoginDialog purpose={purpose} options={login} onClose={closeLogin} />
        </Suspense>
      )}
      <Offline />
      <div role="status">
        {message && (
          <div className="apparait fixed bottom-6 left-1/2 z-30 flex w-max max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-3 rounded-[14px] bg-bleu px-[18px] py-3.5 text-[15px] leading-[1.4] text-white">
            {message}
            <button
              type="button"
              onClick={() => setMessage("")}
              aria-label={t.close}
              className="size-8 flex-none rounded-full bg-white/15"
            >
              ×
            </button>
          </div>
        )}
      </div>
    </Context>
  );
}

function Offline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return (
    <p
      role="status"
      className={offline ? "fixed inset-x-0 bottom-0 z-30 bg-orange px-4 py-2 text-center text-sm" : "hidden"}
    >
      {offline && t.offline}
    </p>
  );
}
