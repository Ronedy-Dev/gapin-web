import { acceptTexts } from "@/app/actions/consent";
import { t } from "@/i18n";
import { platformStatus } from "@/lib/platform";
import { getSession } from "@/server/session";
import { ConsentCheck, ConsentText } from "./consent";
import { ActionForm } from "./seller-forms";

/** Un texte a changé (ou n'a jamais été accepté) : on le redemande, sur toutes les pages, jusqu'à l'accord. */
export async function ConsentBanner() {
  const due = (await getSession())?.to_accept;
  if (!due?.length) return null;
  const status = await platformStatus();
  const versions = { terms: status.terms_version, seller_rules: status.seller_rules_version };
  return (
    <section aria-labelledby="accords" className="mb-5 max-w-[640px] rounded-2xl border-2 border-orange p-4">
      <h2 id="accords" className="mb-2 font-titre text-lg font-semibold">
        {t.consent.title}
      </h2>
      <ActionForm action={acceptTexts} submit={t.consent.accept}>
        {due.map((kind) => (
          <div key={kind}>
            <input type="hidden" name={`${kind}_version`} value={versions[kind]} />
            <ConsentCheck name={kind}>
              <ConsentText kind={kind} />
            </ConsentCheck>
          </div>
        ))}
      </ActionForm>
    </section>
  );
}
