"use client";

import Link from "next/link";
import { useActionState } from "react";
import { teamLogin } from "@/app/actions/equipe";
import { equipe } from "@/i18n/equipe";
import { TurnstileWidget } from "../turnstile-widget";
import { Alert, btn, input, label, quiet, textLink } from "../ui";

export type TeamLogin =
  | { step: "password"; email?: string; error?: string }
  | { step: "enroll"; factorId: string; qr: string; secret: string; error?: string }
  | { step: "code"; factorId: string; error?: string };

const t = equipe.login;

export function TeamLoginForm({ turnstileKey }: { turnstileKey?: string }) {
  const [state, action, pending] = useActionState(teamLogin, { step: "password" } as TeamLogin);
  return (
    <div className="flex w-full flex-col gap-4">
      <h1 className="font-titre text-[26px] font-bold">
        {state.step === "password" ? t.title : state.step === "enroll" ? t.enrollTitle : t.codeTitle}
      </h1>
      <form action={action} className="flex flex-col gap-4">
        {state.step === "password" ? (
          <>
            <input type="hidden" name="intent" value="password" />
            <label className={`flex flex-col gap-1.5 ${label}`}>
              {t.email}
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
                defaultValue={state.email}
                className={input}
              />
            </label>
            <label className={`flex flex-col gap-1.5 ${label}`}>
              {t.password}
              <input name="password" type="password" autoComplete="current-password" required className={input} />
            </label>
            {turnstileKey && <TurnstileWidget siteKey={turnstileKey} resetOn={state} />}
          </>
        ) : (
          <>
            <input type="hidden" name="intent" value="verify" />
            <input type="hidden" name="factorId" value={state.factorId} />
            {state.step === "enroll" && (
              <>
                <p className="leading-normal text-ardoise">{t.enroll}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={state.qr} alt={t.qr} width={200} height={200} className="self-center" />
                <p className="text-sm text-ardoise">
                  {t.manual} <code className="font-semibold break-all text-bleu">{state.secret}</code>
                </p>
              </>
            )}
            <label className={`flex flex-col gap-1.5 ${label}`}>
              {t.code}
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]*"
                maxLength={7}
                required
                autoFocus
                className={input}
              />
            </label>
          </>
        )}
        <Alert error={state.error} />
        <button disabled={pending} className={btn.primary}>
          {state.step === "password" ? t.next : t.verify}
        </button>
      </form>
      {state.step === "password" && (
        <Link href="/equipe/mot-de-passe" prefetch={false} className={`self-center text-sm ${textLink}`}>
          {equipe.forgot.link}
        </Link>
      )}
      {state.step !== "password" && (
        <form action={action} className="self-center">
          <input type="hidden" name="intent" value="restart" />
          <button disabled={pending} className={quiet}>
            {t.restart}
          </button>
        </form>
      )}
    </div>
  );
}
