"use client";

import { useActionState } from "react";
import { manageRole, saveSetting, type Saved } from "@/app/actions/equipe-reglages";
import { equipe } from "@/i18n/equipe";
import { Alert, btn, cardBox, input, label } from "../ui";

const box = "size-4 shrink-0 accent-action";

function Check({ name, value, checked, text }: { name: string; value?: string; checked?: boolean; text: string }) {
  return (
    <label className="flex items-start gap-2">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className={`mt-1 ${box}`} />
      {text}
    </label>
  );
}

export function RoleForm({ id, name, granted }: { id?: string; name?: string; granted?: string[] }) {
  const t = equipe.roles;
  const [state, action, pending] = useActionState(manageRole, {} as Saved);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex max-w-[620px] flex-col gap-4">
      <input type="hidden" name="role" value={id ?? ""} />
      <label className={`flex flex-col gap-1.5 ${label}`}>
        {t.name}
        <input
          name="name"
          required
          minLength={2}
          maxLength={60}
          defaultValue={name}
          autoComplete="off"
          className={input}
        />
      </label>
      <fieldset className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
        <legend className={`mb-1.5 ${label}`}>{t.rights}</legend>
        {Object.entries(t.permissions).map(([key, text]) => (
          <Check key={key} name="permissions" value={key} checked={granted?.includes(key)} text={text} />
        ))}
      </fieldset>
      <Alert error={state.error} info={state.done} />
      <button name="intent" value="save" disabled={pending} className={btn.outline}>
        {id ? t.save : t.create}
      </button>
      {id && (
        <div className="flex flex-col items-start gap-2 border-t border-brume pt-3">
          <Check name="confirmed" text={t.confirmDelete} />
          <button name="intent" value="delete" formNoValidate disabled={pending} className={btn.danger}>
            {t.remove}
          </button>
        </div>
      )}
    </form>
  );
}

export type Setting =
  | { name: "code_channels"; value: string[] }
  | { name: "test_accounts"; value: string[] }
  | { name: "identity_purge_days"; value: number }
  | { name: "terms_version" | "seller_rules_version" | "identity_consent_version"; value: string };

export function SettingForm(setting: Setting) {
  const t = equipe.settings;
  const [state, action, pending] = useActionState(saveSetting, {} as Saved);
  const { title, help } = t.fields[setting.name];
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className={`${cardBox} flex flex-col gap-3 p-4`}>
      <input type="hidden" name="key" value={setting.name} />
      <h2 className="font-titre font-semibold">{title}</h2>
      <p className="text-sm text-ardoise">{help}</p>
      {setting.name === "code_channels" ? (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="sr-only">{title}</legend>
          {Object.entries(t.channels).map(([value, text]) => (
            <Check key={value} name="channels" value={value} checked={setting.value.includes(value)} text={text} />
          ))}
        </fieldset>
      ) : setting.name === "test_accounts" ? (
        <textarea
          name="value"
          aria-label={title}
          rows={3}
          defaultValue={setting.value.join("\n")}
          className={`${input} h-auto py-2.5`}
        />
      ) : (
        <input
          name="value"
          aria-label={title}
          required
          type={setting.name === "identity_purge_days" ? "number" : "text"}
          min={1}
          max={90}
          maxLength={30}
          defaultValue={setting.value}
          className={`${input} max-w-[260px]`}
        />
      )}
      <Check name="confirmed" text={t.confirm} />
      <Alert error={state.error} info={state.done} />
      <button disabled={pending} className={`${btn.outline} self-start`}>
        {t.save}
      </button>
    </form>
  );
}
