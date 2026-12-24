"use client";

import { useState, useTransition } from "react";
import { report } from "@/app/actions/client";
import { t } from "@/i18n";
import { Dialog } from "./dialog";
import { useApp, useSession } from "./providers";
import { Alert, btn, input, label, quiet } from "./ui";

export function ReportButton({
  type,
  target,
  slug,
  about,
  text,
  reasons,
}: {
  type: "product" | "seller" | "review";
  target: string;
  /** Boutique visée : on ne signale pas la sienne. Absent pour un avis reçu. */
  slug?: string;
  about: string;
  text: string;
  reasons: { id: number; label: string }[];
}) {
  const session = useSession();
  const { openLogin, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (slug && session?.shop?.slug === slug) return toast(t.errors.own_shop);
          // Un vendeur signale un avis depuis son espace ; le reste se signale côté client
          if (!session?.has_profile) return openLogin();
          if (type !== "review" && session.space !== "client") return toast(t.errors.wrong_space);
          setDone(false);
          setError(undefined);
          setOpen(true);
        }}
        className={`${quiet} self-start`}
      >
        {text}
      </button>
      <Dialog open={open} title={t.report.title} onClose={() => setOpen(false)}>
        {done ? (
          <>
            <p role="status" className="text-[15px] leading-normal">
              {t.report.done}
            </p>
            <button type="button" onClick={() => setOpen(false)} className={btn.primary}>
              {t.close}
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault(); // garde ce qui est écrit si l’envoi échoue
              const form = new FormData(e.currentTarget);
              if (!form.get("reason")) return setError(t.report.missing);
              start(async () => {
                const result = await report(type, target, form).catch(() => ({ error: t.errors.other }));
                if ("error" in result) setError(result.error);
                else setDone(true);
              });
            }}
            className="flex flex-col gap-3.5"
          >
            <p className="text-sm text-ardoise">{about}</p>
            <fieldset className="flex flex-col gap-1.5">
              <legend className={`${label} mb-1.5`}>{t.report.reason}</legend>
              {reasons.map((r) => (
                <label
                  key={r.id}
                  className="flex min-h-11 items-center rounded-xl border-2 border-brume px-3.5 text-[15px] font-medium transition-colors has-checked:border-bleu has-focus-visible:outline-3 has-focus-visible:outline-orange"
                >
                  <input
                    type="radio"
                    name="reason"
                    value={r.id}
                    onChange={() => setError(undefined)}
                    className="sr-only"
                  />
                  {r.label}
                </label>
              ))}
            </fieldset>
            <Alert error={error} />
            <label htmlFor={`comment-${type}`} className={label}>
              {t.report.comment}
            </label>
            <textarea
              id={`comment-${type}`}
              name="comment"
              rows={3}
              maxLength={1000}
              placeholder={t.report.commentHint}
              className={`${input} h-auto py-2.5`}
            />
            <button disabled={pending} className={btn.primary}>
              {t.report.send}
            </button>
          </form>
        )}
      </Dialog>
    </>
  );
}
