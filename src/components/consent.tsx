import { t } from "@/i18n";

const link = (href: string, text: string) => (
  <a href={href} target="_blank" className="underline">
    {text}
  </a>
);

/** Ce que chaque accord dit : le même texte à la première demande et quand la version change. */
export function ConsentText({ kind }: { kind: "terms" | "seller_rules" }) {
  const c = t.consent;
  if (kind === "seller_rules")
    return (
      <>
        {c.rulesStart} {link("/infos/regles-vendeurs", c.rulesLink)}. {c.rulesEnd}
      </>
    );
  return (
    <>
      {c.termsStart} {link("/infos/conditions", t.login.termsLink)} {t.login.and}{" "}
      {link("/infos/confidentialite", t.login.privacyLink)}. {c.abroad}
    </>
  );
}

/** Case obligatoire, jamais cochée d'avance. */
export function ConsentCheck({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <label className="flex min-h-11 items-start gap-3 text-sm leading-normal font-normal">
      <input type="checkbox" name={name} required className="mt-0.5 size-5 flex-none accent-bleu" />
      <span>{children}</span>
    </label>
  );
}
