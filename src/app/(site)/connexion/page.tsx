import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { LoginPage } from "@/components/login-page";
import { platformStatus } from "@/lib/platform";
import { openPending, PENDING_COOKIE } from "@/server/login";
import { getSession } from "@/server/session";
import type { LoginState } from "@/components/login-state";

export const metadata: Metadata = { title: "Connexion – Gapin" };

/** La même connexion que la fenêtre, en page : lien direct, page protégée ou navigateur sans JavaScript. */
async function Form() {
  const [session, status, store] = await Promise.all([getSession(), platformStatus(), cookies()]);
  const pending = openPending(store.get(PENDING_COOKIE)?.value);
  let initial: LoginState = { step: "contact" };
  if (session?.has_profile) initial = { step: "done", name: session.name ?? "", shop: session.shop ?? undefined };
  else if (session) initial = { step: "profile" };
  else if (pending) initial = { step: "code", channel: pending.channel, target: pending.target };
  return (
    <LoginPage
      initial={initial}
      options={{
        channels: status.code_channels,
        termsVersion: status.terms_version,
        turnstileKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined,
      }}
    />
  );
}

export default function Page() {
  return (
    <div data-centre className="mx-auto my-10 w-full max-w-[440px] rounded-[20px] border border-brume p-6">
      <Suspense fallback={<span className="attente block h-72 rounded-xl" />}>
        <Form />
      </Suspense>
    </div>
  );
}
