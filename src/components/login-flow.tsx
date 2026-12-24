"use client";

import { use, useActionState, useEffect, useRef, useState } from "react";
import { login } from "@/app/actions/login";
import { t } from "@/i18n";
import type { Space } from "@/lib/space";
import type { Channel } from "@/server/channels";
import type { LoginState } from "./login-state";
import { TurnstileWidget } from "./turnstile-widget";
import { Alert, btn, input, label, quiet } from "./ui";

export type LoginOptions = { channels: Channel[]; termsVersion: string; turnstileKey?: string };
type Props = {
  options: Promise<LoginOptions>;
  initial?: LoginState;
  intro: string;
  /** Espace imposé par l’endroit d’où l’on vient ; sans lui, la personne choisit. */
  space?: Space;
  done: (state: LoginState) => React.ReactNode;
  onStep?: (step: LoginState["step"]) => void;
};

export function LoginFlow({ options, initial = { step: "contact" }, intro, space, done, onStep }: Props) {
  const { channels, termsVersion, turnstileKey } = use(options);
  const [state, action, pending] = useActionState(login, initial);
  useEffect(() => onStep?.(state.step), [state.step, onStep]);

  if (state.step === "done") return done(state);
  if (state.step === "profile")
    return (
      <form action={action} className="flex flex-col gap-3.5">
        <label htmlFor="firstName" className={label}>
          {t.login.firstName}
        </label>
        <input
          id="firstName"
          name="firstName"
          autoComplete="given-name"
          required
          minLength={2}
          maxLength={60}
          defaultValue={state.value}
          aria-describedby="name-hint"
          className={input}
        />
        <p id="name-hint" className="-mt-2 text-sm text-ardoise">
          {t.login.firstNameHint}
        </p>
        <input type="hidden" name="termsVersion" value={termsVersion} />
        <label className="flex min-h-11 items-start gap-3 text-sm leading-normal">
          <input type="checkbox" name="terms" required className="mt-0.5 size-5 flex-none accent-bleu" />
          <span>
            {t.login.accept}{" "}
            <a href="/infos/conditions" target="_blank" className="underline">
              {t.login.termsLink}
            </a>{" "}
            {t.login.and}{" "}
            <a href="/infos/confidentialite" target="_blank" className="underline">
              {t.login.privacyLink}
            </a>
            .
          </span>
        </label>
        <Alert error={state.error} />
        <button name="intent" value="profile" disabled={pending} className={btn.primary}>
          {t.login.create}
        </button>
      </form>
    );
  if (state.step === "code")
    return (
      <CodeStep key={state.channel} state={state} action={action} pending={pending} sms={channels.includes("sms")} />
    );
  if (!channels.length) return <p>{t.login.unavailable}</p>;
  return (
    <ContactStep {...{ state, action, pending, channels, intro, turnstileKey }}>
      {space ? <input type="hidden" name="space" value={space} /> : <SpaceChoice chosen={state.space ?? "client"} />}
    </ContactStep>
  );
}

type StepProps = { state: LoginState; action: (form: FormData) => void; pending: boolean };

export function ContactStep({
  state,
  action,
  pending,
  channels,
  intro,
  turnstileKey,
  children,
}: StepProps & { channels: Channel[]; intro: string; turnstileKey?: string; children?: React.ReactNode }) {
  const first = state.channel && channels.includes(state.channel) ? state.channel : channels[0];
  const [channel, setChannel] = useState<Channel>(first);
  const mail = channel === "email";
  return (
    <form action={action} className="flex flex-col gap-3.5">
      <p className="text-sm leading-normal text-ardoise">{intro}</p>
      {children}
      <fieldset className={channels.length > 1 ? "" : "sr-only"}>
        <legend className="sr-only">{t.login.via}</legend>
        <div className="grid auto-cols-fr grid-flow-col gap-2">
          {channels.map((c) => (
            <label
              key={c}
              className="flex h-11 items-center justify-center rounded-xl border-2 border-brume text-sm font-semibold transition-colors has-checked:border-bleu has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-orange"
            >
              <input
                type="radio"
                name="channel"
                value={c}
                checked={channel === c}
                onChange={() => setChannel(c)}
                className="sr-only"
              />
              {t.login.channels[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="contact" className={label}>
        {t.login.fields[channel].label}
      </label>
      <input
        key={mail ? "mail" : "tel"}
        id="contact"
        name="contact"
        type={mail ? "email" : "tel"}
        autoComplete={mail ? "email" : "tel"}
        enterKeyHint="send"
        spellCheck={false}
        placeholder={t.login.fields[channel].hint}
        required
        maxLength={254}
        defaultValue={state.channel === channel || !mail ? state.value : undefined}
        aria-invalid={state.error ? true : undefined}
        aria-describedby="contact-error"
        className={input}
      />
      {turnstileKey && <TurnstileWidget siteKey={turnstileKey} resetOn={state} />}
      <div id="contact-error" className="empty:hidden">
        <Alert error={state.error} />
      </div>
      <button name="intent" value="send" disabled={pending} className={btn.primary}>
        {pending ? t.login.sending : t.login.send}
      </button>
    </form>
  );
}

function SpaceChoice({ chosen }: { chosen: Space }) {
  return (
    <fieldset>
      <legend className={`${label} mb-1.5`}>{t.login.as}</legend>
      <div className="grid grid-cols-2 gap-2">
        {(["client", "seller"] as const).map((x) => (
          <label
            key={x}
            className="flex h-11 items-center justify-center rounded-xl border-2 border-brume text-sm font-semibold transition-colors has-checked:border-bleu has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-orange"
          >
            <input type="radio" name="space" value={x} defaultChecked={x === chosen} className="sr-only" />
            {t.login.spaces[x]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CodeStep({ state, action, pending, sms }: StepProps & { sms: boolean }) {
  const [waiting, setWaiting] = useState(true); // évite de demander un second code trop tôt
  const form = useRef<HTMLFormElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const channel = state.channel ?? "email";
  useEffect(() => {
    const timer = setTimeout(() => setWaiting(false), 45_000);
    return () => clearTimeout(timer);
  }, []);
  // Lecture automatique du SMS (WebOTP) quand le navigateur la propose ; sinon saisie normale
  useEffect(() => {
    if (!("OTPCredential" in window)) return;
    const abort = new AbortController();
    navigator.credentials
      .get({ otp: { transport: ["sms"] }, signal: abort.signal } as CredentialRequestOptions)
      .then((otp) => {
        const value = (otp as { code?: string } | null)?.code;
        if (!value || !code.current) return;
        code.current.value = value;
        form.current?.requestSubmit();
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  return (
    <>
      <form ref={form} action={action} className="flex flex-col gap-3.5">
        <input type="hidden" name="intent" value="verify" />
        <p className="text-sm break-words text-ardoise">{t.login.sentTo(t.login.sent[channel], state.target ?? "")}</p>
        <label htmlFor="code" className={label}>
          {t.login.code}
        </label>
        <input
          ref={code}
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          aria-invalid={state.error ? true : undefined}
          className={`${input} font-titre text-[22px] font-semibold tracking-[0.2em]`}
        />
        <Alert error={state.error} info={state.info} />
        <button disabled={pending} className={btn.primary}>
          {pending ? t.login.checking : t.login.validate}
        </button>
      </form>
      <form action={action} className="flex flex-wrap gap-x-5">
        {waiting && <p className="w-full text-sm text-ardoise">{t.login.wait}</p>}
        <button name="intent" value="resend" disabled={pending || waiting} className={quiet}>
          {t.login.resend}
        </button>
        {channel === "whatsapp" && sms && (
          <button name="intent" value="sms" disabled={pending || waiting} className={quiet}>
            {t.login.bySms}
          </button>
        )}
        <button name="intent" value="change" disabled={pending} className={quiet}>
          {t.login.change}
        </button>
      </form>
    </>
  );
}
