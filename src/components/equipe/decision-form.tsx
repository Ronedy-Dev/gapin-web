"use client";

import { useActionState } from "react";
import { decide, type Decided } from "@/app/actions/equipe";
import { equipe } from "@/i18n/equipe";
import { Alert, btn, input, label } from "../ui";

const t = equipe.decision;

/** `canApprove` : la pièce est affichée à l'écran. `seen` : version de la boutique examinée. */
export function DecisionForm({ seller, seen, canApprove }: { seller: string; seen: string; canApprove: boolean }) {
  const [state, action, pending] = useActionState(decide, {} as Decided);
  return (
    <form
      action={action}
      onReset={(e) => e.preventDefault()} // le motif déjà écrit reste si la décision est refusée
      className="flex max-w-[520px] flex-col gap-3"
    >
      <input type="hidden" name="seller" value={seller} />
      <input type="hidden" name="seen" value={seen} />
      {canApprove ? (
        <>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" name="compared" className="mt-1 size-4 accent-action" />
            {t.compared}
          </label>
          <button name="decision" value="approved" disabled={pending} className={`${btn.green} h-[50px]`}>
            {t.approve}
          </button>
        </>
      ) : (
        <p className="text-ardoise">{t.showFirst}</p>
      )}
      <label className={`mt-3 flex flex-col gap-1.5 ${label}`}>
        {t.reason}
        <textarea name="reason" maxLength={500} rows={3} className={`${input} h-auto py-2.5 font-normal`} />
      </label>
      <div className="flex flex-wrap gap-3">
        <button name="decision" value="resubmit" disabled={pending} className={btn.outline}>
          {t.resubmit}
        </button>
        <button name="decision" value="rejected" disabled={pending} className={btn.danger}>
          {t.reject}
        </button>
      </div>
      <Alert error={state.error} />
    </form>
  );
}
