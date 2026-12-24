import { AddPhone } from "@/components/add-phone";
import { AccountExit } from "@/components/space";
import { btn, input, label } from "@/components/ui";
import { LANGUAGES, t } from "@/i18n";
import { platformStatus } from "@/lib/platform";
import { phoneStep } from "@/server/phone-pending";

const row = `${label} flex flex-col gap-1.5`;

export function LanguageField() {
  return (
    <label className={`${row} w-full`}>
      {t.space.language}
      <select className={input} defaultValue="fr">
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} disabled={!l.open}>
            {l.open ? l.name : t.space.soon(l.name)}
          </option>
        ))}
      </select>
    </label>
  );
}

export async function Phone({ login }: { login: string | null }) {
  const channels = (await platformStatus()).code_channels.filter((c) => c !== "email");
  const number = login?.startsWith("+") ? login : null;
  return (
    <section className="flex flex-col gap-3 border-t border-brume pt-4">
      <h2 className="font-titre text-lg font-semibold">{t.phone.title}</h2>
      {number ? (
        <p>{t.phone.current(number)}</p>
      ) : channels.length ? (
        <AddPhone channels={channels} initial={await phoneStep()} />
      ) : (
        <p className="text-sm text-ardoise">{t.phone.soon}</p>
      )}
    </section>
  );
}

/** Données, suppression et déconnexion : disponibles dans les deux espaces. */
export function AccountData() {
  return (
    <div className="flex flex-col items-start gap-2.5 border-t border-brume pt-4">
      <a href="/api/moi/export" download className={btn.outline}>
        {t.space.export}
      </a>
      <AccountExit />
    </div>
  );
}
