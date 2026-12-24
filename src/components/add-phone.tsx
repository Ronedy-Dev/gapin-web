"use client";

import { useActionState } from "react";
import { addPhone } from "@/app/actions/phone";
import { t } from "@/i18n";
import type { Channel } from "@/server/channels";
import { CodeStep, ContactStep } from "./login-flow";
import type { LoginState } from "./login-state";

/** Mêmes deux étapes que la connexion. La page se met à jour dès que le numéro est vérifié. */
export function AddPhone({ channels, initial }: { channels: Channel[]; initial: LoginState }) {
  const [state, action, pending] = useActionState(addPhone, initial);
  if (state.step === "done") return <p className="text-sapin">{t.phone.added}</p>;
  if (state.step === "code")
    return (
      <CodeStep key={state.channel} state={state} action={action} pending={pending} sms={channels.includes("sms")} />
    );
  return (
    <ContactStep
      state={state}
      action={action}
      pending={pending}
      channels={channels}
      intro={t.phone.intro}
      turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
    />
  );
}
