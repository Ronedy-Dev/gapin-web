"use client";

import { useActionState } from "react";
import { closeShop, sanction, settleReports, type Moderated } from "@/app/actions/equipe-moderation";
import { equipe } from "@/i18n/equipe";
import { Alert, btn, input, label } from "../ui";

const t = equipe.moderation;
type Status = "draft" | "pending" | "verified" | "rejected" | "suspended" | "banned";

/** Sanctions d'une boutique ; seuls les boutons permis par le rôle et l'état sont proposés. */
export function SanctionForm({ seller, status, can }: { seller: string; status: Status; can: string[] }) {
  const [state, action, pending] = useActionState(sanction, {} as Moderated);
  const suspend = can.includes("suspend");
  const button = (value: keyof typeof t.sanctions, style: string) => (
    <button name="decision" value={value} disabled={pending} className={style}>
      {t.sanctions[value]}
    </button>
  );
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex max-w-[520px] flex-col gap-3">
      <input type="hidden" name="seller" value={seller} />
      <label className={`flex flex-col gap-1.5 ${label}`}>
        {equipe.decision.reason}
        <textarea name="reason" maxLength={500} rows={3} className={`${input} h-auto py-2.5 font-normal`} />
      </label>
      <div className="flex flex-wrap gap-3">
        {can.includes("reports") && button("warned", btn.outline)}
        {can.includes("validate") && status === "verified" && button("resubmit", btn.outline)}
        {suspend && (status === "suspended" || status === "banned") && button("restored", btn.green)}
        {suspend && status !== "suspended" && status !== "banned" && button("suspended", btn.danger)}
        {suspend && status !== "banned" && button("banned", btn.danger)}
      </div>
      {suspend && status !== "banned" && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirmed" className="mt-0.5 size-4 accent-action" />
          {t.banHelp}
        </label>
      )}
      <Alert error={state.error} info={state.done} />
    </form>
  );
}

export function ReportForm({
  type,
  target,
  upto,
  removed,
}: {
  type: "seller" | "product" | "review";
  target: string;
  upto: string;
  removed: boolean;
}) {
  const [state, action, pending] = useActionState(settleReports, {} as Moderated);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex max-w-[520px] flex-col gap-3">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="target" value={target} />
      <input type="hidden" name="upto" value={upto} />
      <label className={`flex flex-col gap-1.5 ${label}`}>
        {type === "seller" ? t.conclusion : t.conclusionSeen}
        <textarea
          name="reason"
          required
          minLength={3}
          maxLength={500}
          rows={2}
          className={`${input} h-auto py-2.5 font-normal`}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        {type !== "seller" && (
          <button
            name="decision"
            value={removed ? "restore" : "remove"}
            disabled={pending}
            className={removed ? btn.green : btn.danger}
          >
            {removed ? t.restore[type] : t.remove[type]}
          </button>
        )}
        {type === "seller" && (
          <button name="decision" value="done" disabled={pending} className={btn.navy}>
            {t.treated}
          </button>
        )}
        <button name="decision" value="dismiss" disabled={pending} className={btn.outline}>
          {t.dismiss}
        </button>
      </div>
      <Alert error={state.error} info={state.done} />
    </form>
  );
}

export function CloseShopForm({ seller, name }: { seller: string; name: string }) {
  const [state, action, pending] = useActionState(closeShop, {} as Moderated);
  const c = equipe.close;
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex max-w-[520px] flex-col gap-3">
      <input type="hidden" name="seller" value={seller} />
      <p className="text-sm leading-normal text-ardoise">{c.help}</p>
      <label className={`flex flex-col gap-1.5 ${label}`}>
        {c.name(name)}
        <input name="name" required autoComplete="off" className={input} />
      </label>
      <label className={`flex flex-col gap-1.5 ${label}`}>
        {c.reason}
        <input name="reason" required minLength={3} maxLength={500} className={input} />
      </label>
      <button disabled={pending} className={btn.danger}>
        {c.submit}
      </button>
      <Alert error={state.error} info={state.done} />
    </form>
  );
}
