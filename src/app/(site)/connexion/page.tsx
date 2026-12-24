import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { LoginPage } from "@/components/login-page";
import { SwitchSpace } from "@/components/switch-space";
import { btn } from "@/components/ui";
import { t } from "@/i18n";
import { platformStatus } from "@/lib/platform";
import { spaceOf } from "@/lib/space";
import { openPending, PENDING_COOKIE } from "@/server/login";
import { getSession } from "@/server/session";
import type { LoginState } from "@/components/login-state";

export const metadata: Metadata = { title: "Connexion – Gapin" };

/** La même connexion que la fenêtre, en page : lien direct, page protégée ou navigateur sans JavaScript. */
async function Form({ searchParams }: Pick<PageProps<"/connexion">, "searchParams">) {
  const [session, status, store, query] = await Promise.all([getSession(), platformStatus(), cookies(), searchParams]);
  const space = spaceOf(query.espace);
  const pending = openPending(store.get(PENDING_COOKIE)?.value);
  // Déjà connecté : passer dans l'autre espace ne demande qu'un geste, sans code
  if (session?.has_profile && space && session.space !== space && (space === "client" || session.shop))
    return (
      <div className="flex flex-col gap-3.5">
        <h1 className="font-titre text-xl font-semibold">{t.header.switchTo[space]}</h1>
        <p className="text-sm text-ardoise">{t.login.connectedAs(session.name ?? "")}</p>
        <SwitchSpace to={space} className={`${btn.primary} w-full`} />
      </div>
    );
  let initial: LoginState = { step: "contact" };
  if (session?.has_profile)
    initial = {
      step: "done",
      name: session.name ?? "",
      shop: session.shop ?? undefined,
      space: session.space ?? "client",
    };
  else if (session && !session.has_profile) initial = { step: "profile" };
  else if (pending) initial = { step: "code", channel: pending.channel, target: pending.target };
  return (
    <LoginPage
      initial={initial}
      space={space}
      options={{
        channels: status.code_channels,
        termsVersion: status.terms_version,
        turnstileKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined,
      }}
    />
  );
}

export default function Page({ searchParams }: PageProps<"/connexion">) {
  return (
    <div data-centre className="mx-auto my-10 w-full max-w-[440px] rounded-[20px] border border-brume p-6">
      <Suspense fallback={<span className="attente block h-72 rounded-xl" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
