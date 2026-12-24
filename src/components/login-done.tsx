"use client";

import Link from "next/link";
import { t } from "@/i18n";
import type { LoginState } from "./login-state";
import { btn } from "./ui";

export function LoginDone({ state, onLeave }: { state: LoginState; onLeave?: () => void }) {
  const visible = state.shop?.status === "verified";
  return (
    <>
      <p className="text-[15px] leading-normal">
        {state.shop ? t.login.welcomeShop(state.shop.name) : t.login.welcome(state.name ?? "")}
      </p>
      {visible && (
        <Link href={`/b/${state.shop!.slug}`} onClick={onLeave} className={btn.contact}>
          {t.login.toShop}
        </Link>
      )}
      <Link href="/mon-espace" onClick={onLeave} className={visible ? `${btn.outline} h-[50px]` : btn.primary}>
        {state.shop ? t.login.asClient : t.login.toSpace}
      </Link>
    </>
  );
}
