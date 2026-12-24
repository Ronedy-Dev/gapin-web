"use client";

import { useActionState } from "react";
import { inviteMember, manageMember, type Managed } from "@/app/actions/equipe-membres";
import { equipe } from "@/i18n/equipe";
import { Alert, btn, input, label } from "../ui";

const t = equipe.members;
export type Choice = { id: string; name: string };

function Result({ state }: { state: Managed }) {
  return (
    <>
      <Alert error={state.error} info={state.done} />
      {state.link && (
        <div className="flex flex-col gap-1.5 rounded-2xl bg-bulle p-4">
          <label className={`flex flex-col gap-1.5 ${label}`}>
            {t.link}
            <input readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} className={input} />
          </label>
          <p className="text-sm">{t.linkHelp}</p>
        </div>
      )}
    </>
  );
}

function RoleAndCountries({
  roles,
  countries,
  role,
  checked,
}: {
  roles: Choice[];
  countries: Choice[];
  role?: string;
  checked?: string[];
}) {
  return (
    <>
      <label className={`flex flex-col gap-1.5 ${label}`}>
        {t.role}
        <select name="role" required defaultValue={role ?? ""} className={input}>
          <option value="" disabled />
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className={`mb-1.5 ${label}`}>{t.countries}</legend>
        {countries.map((c) => (
          <label key={c.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              name="countries"
              value={c.id}
              defaultChecked={checked?.includes(c.id)}
              className="size-4 accent-action"
            />
            {c.name}
          </label>
        ))}
      </fieldset>
    </>
  );
}

export function InviteForm({ roles, countries }: { roles: Choice[]; countries: Choice[] }) {
  const [state, action, pending] = useActionState(inviteMember, {} as Managed);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex max-w-[520px] flex-col gap-4">
      {/* Les champs se vident après une réussite, et gardent la saisie après un refus */}
      <div key={state.link ?? "new"} className="flex flex-col gap-4">
        <label className={`flex flex-col gap-1.5 ${label}`}>
          {t.name}
          <input name="name" required minLength={2} maxLength={80} autoComplete="off" className={input} />
        </label>
        <label className={`flex flex-col gap-1.5 ${label}`}>
          {t.email}
          <input name="email" type="email" required autoComplete="off" className={input} />
        </label>
        <RoleAndCountries roles={roles} countries={countries} />
      </div>
      <Result state={state} />
      <button disabled={pending} className={btn.primary}>
        {t.create}
      </button>
    </form>
  );
}

export function MemberForm({
  user,
  role,
  status,
  checked,
  roles,
  countries,
}: {
  user: string;
  role: string;
  status: string;
  checked: string[];
  roles: Choice[];
  countries: Choice[];
}) {
  const [state, action, pending] = useActionState(manageMember, {} as Managed);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="mt-3 flex max-w-[520px] flex-col gap-4">
      <input type="hidden" name="user" value={user} />
      <RoleAndCountries roles={roles} countries={countries} role={role} checked={checked} />
      {status !== "invited" && (
        <label className={`flex flex-col gap-1.5 ${label}`}>
          {t.state}
          <select name="status" defaultValue={status} className={input}>
            <option value="active">{t.states.active}</option>
            <option value="suspended">{t.states.suspended}</option>
          </select>
        </label>
      )}
      <button name="intent" value="save" disabled={pending} className={btn.outline}>
        {t.save}
      </button>
      <div className="flex flex-col items-start gap-2 border-t border-brume pt-3">
        <p className="text-sm text-ardoise">{t.resetHelp}</p>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="confirmed" className="size-4 accent-action" />
          {t.confirm}
        </label>
        <div className="flex flex-wrap gap-3">
          {status !== "suspended" && (
            <button name="intent" value="reset" disabled={pending} className={btn.danger}>
              {t.reset}
            </button>
          )}
          {status === "invited" && (
            <button name="intent" value="cancel" disabled={pending} className={btn.danger}>
              {t.cancel}
            </button>
          )}
        </div>
      </div>
      <Result state={state} />
    </form>
  );
}
