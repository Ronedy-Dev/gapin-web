"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { closeAccount, rate, signOut } from "@/app/actions/client";
import { t } from "@/i18n";
import { CodeInput } from "./code-input";
import { Dialog } from "./dialog";
import { useApp } from "./providers";
import { Alert, btn, input, label } from "./ui";

export function RateButton({ productId, about }: { productId: string; about: string }) {
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(0);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const { toast } = useApp();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn.outline}>
        {t.rate.title}
      </button>
      <Dialog open={open} title={t.rate.title} onClose={() => setOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault(); // garde ce qui est écrit si l’envoi échoue
            const form = new FormData(e.currentTarget);
            if (!stars) return setError(t.rate.missing);
            start(async () => {
              const result = await rate(productId, form).catch(() => ({ error: t.errors.other }));
              if ("error" in result) return setError(result.error);
              setOpen(false);
              toast(t.rate.done);
            });
          }}
          className="flex flex-col gap-3.5"
        >
          <p className="text-sm text-ardoise">{about}</p>
          <fieldset className="flex gap-1.5">
            <legend className="sr-only">{t.rate.group}</legend>
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className={`flex size-12 items-center justify-center rounded-xl border border-brume text-[26px] transition-colors has-focus-visible:outline-3 has-focus-visible:outline-orange ${n <= stars ? "text-orange" : "text-trait"}`}
              >
                <input
                  type="radio"
                  name="rating"
                  value={n}
                  aria-label={t.rate.star(n)}
                  checked={n === stars}
                  onChange={() => {
                    setStars(n);
                    setError(undefined);
                  }}
                  className="sr-only"
                />
                <span aria-hidden="true">★</span>
              </label>
            ))}
          </fieldset>
          <Alert error={error} />
          <label htmlFor={`rate-${productId}`} className={label}>
            {t.rate.comment}
          </label>
          <textarea
            id={`rate-${productId}`}
            name="comment"
            rows={3}
            maxLength={1000}
            placeholder={t.rate.commentHint}
            className={`${input} h-auto py-2.5`}
          />
          <p className="text-xs text-ardoise">{t.rate.public}</p>
          <button disabled={pending} className={btn.primary}>
            {t.rate.send}
          </button>
        </form>
      </Dialog>
    </>
  );
}

export function AccountExit() {
  const router = useRouter();
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<string>(); // « Code envoyé à … » : un code est attendu
  const [pending, start] = useTransition();
  const leave = (action: () => ReturnType<typeof closeAccount>, message: string) =>
    start(async () => {
      setError(undefined);
      const result = await action().catch(() => ({ error: t.errors.other }));
      if ("error" in result) return setError(result.error);
      if ("confirm" in result) return setConfirm(result.confirm);
      toast(message);
      router.push("/");
    });
  const close = () => {
    setOpen(false);
    setConfirm(undefined);
    setError(undefined);
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn.danger}>
        {t.space.remove}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => leave(signOut, t.space.loggedOut)}
        className="py-2 text-sm font-medium underline"
      >
        {t.space.logout}
      </button>
      <Dialog open={open} title={t.space.removeTitle} onClose={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = String(new FormData(e.currentTarget).get("code") ?? "");
            leave(() => closeAccount(code), t.space.removed);
          }}
          className="flex flex-col gap-3.5"
        >
          <p className="text-[15px] leading-normal">{t.space.removeText}</p>
          {confirm && (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {t.login.code}
              <span className="font-normal break-words text-ardoise">
                {confirm} {t.seller.codeHint}
              </span>
              <CodeInput autoFocus />
            </label>
          )}
          <Alert error={error} />
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={close} className={`${btn.outline} h-[50px] flex-[1_1_140px] text-base`}>
              {t.space.keep}
            </button>
            <button
              disabled={pending}
              className="h-[50px] flex-[1_1_140px] rounded-full bg-alerte font-titre text-base font-semibold text-white disabled:opacity-60"
            >
              {confirm ? t.space.confirm : t.space.getCode}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function LogoutButton({ className }: { className: string }) {
  const router = useRouter();
  const { toast } = useApp();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await signOut().catch(() => ({ error: t.errors.other }));
          if ("error" in result) return toast(result.error);
          toast(t.space.loggedOut);
          router.push("/");
        })
      }
      className={className}
    >
      {t.space.logout}
    </button>
  );
}
