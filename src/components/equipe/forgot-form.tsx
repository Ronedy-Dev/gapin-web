"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword } from "@/app/actions/equipe-motdepasse";
import { equipe } from "@/i18n/equipe";
import { TurnstileWidget } from "../turnstile-widget";
import { Alert, btn, input, label, quiet, textLink } from "../ui";

export type Reset =
  | { step: "email"; email?: string; error?: string }
  | { step: "code"; email: string; error?: string }
  | { step: "password"; error?: string };

const t = equipe.forgot;

const code = (text: string) => (
  <label className={`flex flex-col gap-1.5 ${label}`}>
    {text}
    <input
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9 ]*"
      maxLength={7}
      required
      className={input}
    />
  </label>
);

export function ForgotForm({ turnstileKey }: { turnstileKey?: string }) {
  const [state, action, pending] = useActionState(resetPassword, { step: "email" } as Reset);
  return (
    <div className="flex w-full flex-col gap-4">
      <h1 className="font-titre text-[26px] font-bold">{t.title}</h1>
      <p className="leading-normal text-ardoise">{state.step === "code" ? t.sent(state.email) : t.intro}</p>
      {/* La clé vide les champs d'une étape à l'autre */}
      <form key={state.step} action={action} onReset={(e) => e.preventDefault()} className="flex flex-col gap-4">
        <input
          type="hidden"
          name="intent"
          value={state.step === "email" ? "send" : state.step === "code" ? "code" : "save"}
        />
        {state.step === "email" && (
          <>
            <label className={`flex flex-col gap-1.5 ${label}`}>
              {equipe.login.email}
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
                defaultValue={state.email}
                className={input}
              />
            </label>
            {turnstileKey && <TurnstileWidget siteKey={turnstileKey} resetOn={state} />}
          </>
        )}
        {state.step === "code" && code(t.emailCode)}
        {state.step === "password" && (
          <>
            {(["password", "confirm"] as const).map((name) => (
              <label key={name} className={`flex flex-col gap-1.5 ${label}`}>
                {equipe.invitation[name]}
                <input
                  name={name}
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  required
                  className={input}
                />
              </label>
            ))}
            {code(t.appCode)}
          </>
        )}
        <Alert error={state.error} />
        <button disabled={pending} className={btn.primary}>
          {state.step === "email" ? t.send : state.step === "code" ? t.next : t.save}
        </button>
      </form>
      {state.step !== "email" && (
        <form action={action} className="self-center">
          <input type="hidden" name="intent" value="restart" />
          <button disabled={pending} className={quiet}>
            {equipe.login.restart}
          </button>
        </form>
      )}
      <Link href="/equipe/connexion" prefetch={false} className={`self-center text-sm ${textLink}`}>
        {t.back}
      </Link>
    </div>
  );
}
