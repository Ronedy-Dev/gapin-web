"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { SellerResult } from "@/app/actions/seller";
import { t } from "@/i18n";
import { CodeInput } from "./code-input";
import { Dialog } from "./dialog";
import { useApp } from "./providers";
import { Alert, btn } from "./ui";

/** Lance une action, affiche son refus, suit sa redirection ou annonce sa réussite. */
function useRun() {
  const router = useRouter();
  const { toast } = useApp();
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<string>(); // « Code envoyé à … » : un code est attendu
  const [pending, start] = useTransition();
  const run = (action: () => Promise<SellerResult>, done?: () => void) =>
    start(async () => {
      setError(undefined);
      const result = await action().catch(() => ({ error: t.errors.other }));
      if ("error" in result) return setError(result.error);
      if ("confirm" in result) return setConfirm(result.confirm);
      setConfirm(undefined);
      if (result.message) toast(result.message);
      if (result.to) router.push(result.to);
      done?.();
    });
  return { error, confirm, pending, run };
}

/** Formulaire qui garde ce qui est écrit quand l'envoi échoue. */
export function ActionForm({
  action,
  submit,
  children,
}: {
  action: (form: FormData) => Promise<SellerResult>;
  submit: string;
  children: React.ReactNode;
}) {
  const { error, confirm, pending, run } = useRun();
  return (
    <form
      method="post" // sans JavaScript, rien de saisi ne doit finir dans l'adresse
      onSubmit={(e) => {
        e.preventDefault();
        const element = e.currentTarget;
        const form = new FormData(element);
        // Next.js garde la page quittée en mémoire : sans remise à zéro, l'ancien formulaire reviendrait rempli
        run(async () => {
          const result = await action(form);
          if ("to" in result && result.to) element.reset();
          return result;
        });
      }}
      className="flex flex-col gap-4"
    >
      {children}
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
      <button disabled={pending} className={btn.primary}>
        {pending ? t.seller.sending : confirm ? t.seller.confirmCode : submit}
      </button>
    </form>
  );
}

export function ActionButton({ action, label }: { action: () => Promise<SellerResult>; label: string }) {
  const { error, pending, run } = useRun();
  return (
    <>
      <button type="button" disabled={pending} onClick={() => run(action)} className={btn.outline}>
        {label}
      </button>
      <Alert error={error} />
    </>
  );
}

export function DeleteButton({ action, name }: { action: () => Promise<SellerResult>; name: string }) {
  const [open, setOpen] = useState(false);
  const { error, pending, run } = useRun();
  const p = t.seller.products;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn.danger}>
        {p.remove}
      </button>
      <Dialog open={open} title={p.removeTitle} onClose={() => setOpen(false)}>
        <p className="text-[15px] leading-normal break-words">
          <strong>{name}</strong> : {p.removeText}
        </p>
        <Alert error={error} />
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => setOpen(false)} className={`${btn.outline} h-[50px] flex-[1_1_140px]`}>
            {p.keep}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(action, () => setOpen(false))}
            className="h-[50px] flex-[1_1_140px] rounded-full bg-alerte font-titre text-base font-semibold text-white disabled:opacity-60"
          >
            {p.remove}
          </button>
        </div>
      </Dialog>
    </>
  );
}
