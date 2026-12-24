"use client";

import { t } from "@/i18n";
import { signInTo } from "@/lib/space";
import { useApp } from "./providers";
import { btn } from "./ui";

/** Ouvre la fenêtre de connexion ; la page se met à jour ensuite. Sans JavaScript : la page de connexion. */
export function SellLogin() {
  const { openLogin } = useApp();
  return (
    <a
      href={signInTo("seller")}
      onClick={(e) => {
        e.preventDefault();
        openLogin({ kind: "login", space: "seller" });
      }}
      className={btn.primary}
    >
      {t.sellPage.login}
    </a>
  );
}
