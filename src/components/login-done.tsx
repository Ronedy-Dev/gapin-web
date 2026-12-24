"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { t } from "@/i18n";
import type { LoginState } from "./login-state";
import { btn } from "./ui";

export function LoginDone({ state, onLeave }: { state: LoginState; onLeave?: () => void }) {
  const router = useRouter();
  const seller = state.space === "seller" && !!state.shop;
  // Connexion vendeur : on arrive directement dans l'espace boutique
  useEffect(() => {
    if (!seller) return;
    onLeave?.();
    router.replace("/ma-boutique");
  }, [seller, onLeave, router]);
  return (
    <>
      <p className="text-[15px] leading-normal">
        {seller ? t.login.welcomeShop(state.shop!.name) : t.login.welcome(state.name ?? "")}
      </p>
      <Link href={seller ? "/ma-boutique" : "/mon-espace"} onClick={onLeave} className={btn.primary}>
        {seller ? t.login.toShop : t.login.toSpace}
      </Link>
    </>
  );
}
