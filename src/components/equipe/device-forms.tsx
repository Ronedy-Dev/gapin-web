"use client";

import { useActionState } from "react";
import { manageDevice, type Device } from "@/app/actions/equipe-appareils";
import { equipe } from "@/i18n/equipe";
import { Alert, btn, cardBox, input, label } from "../ui";

const t = equipe.devices;

export function DeviceForms({ devices }: { devices: { id: string; name: string; added: string }[] }) {
  const [state, action, pending] = useActionState(manageDevice, { step: "idle" } as Device);
  return (
    <div className="flex max-w-[520px] flex-col gap-5">
      <ul className="flex flex-col gap-3">
        {devices.map((d) => (
          <li key={d.id} className={`${cardBox} flex items-center justify-between gap-3 p-4`}>
            <div>
              <p className="font-semibold">{d.name}</p>
              <p className="text-sm text-ardoise">{t.added(d.added)}</p>
            </div>
            {devices.length > 1 && (
              <form action={action}>
                <input type="hidden" name="factorId" value={d.id} />
                <button name="intent" value="remove" disabled={pending} className={btn.danger}>
                  {t.remove}
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {state.step === "scan" ? (
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="intent" value="confirm" />
          <input type="hidden" name="factorId" value={state.factorId} />
          <p className="leading-normal text-ardoise">{equipe.login.enroll}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={state.qr} alt={equipe.login.qr} width={200} height={200} className="self-center" />
          <p className="text-sm text-ardoise">
            {equipe.login.manual} <code className="font-semibold break-all text-bleu">{state.secret}</code>
          </p>
          <label className={`flex flex-col gap-1.5 ${label}`}>
            {equipe.login.code}
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              required
              className={input}
            />
          </label>
          <Alert error={state.error} />
          <button disabled={pending} className={btn.primary}>
            {t.confirm}
          </button>
        </form>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="intent" value="add" />
          <label className={`flex flex-col gap-1.5 ${label}`}>
            {t.name}
            <input name="name" required minLength={2} maxLength={40} className={input} />
          </label>
          <Alert error={state.error} info={state.done} />
          <button disabled={pending} className={btn.primary}>
            {t.add}
          </button>
        </form>
      )}
    </div>
  );
}
