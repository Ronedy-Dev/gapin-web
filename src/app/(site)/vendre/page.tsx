import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { openShop } from "@/app/actions/seller";
import { SellLogin } from "@/components/sell-login";
import { ActionForm } from "@/components/seller-forms";
import { CategorySelect, field, hint } from "@/components/seller-pages";
import { btn, Crumbs, h1, input, Notice } from "@/components/ui";
import { t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { inCountry } from "@/lib/format";
import { platformStatus } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { categories } from "@/server/catalog";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Vendre sur Gapin" };

/** Ce qui manque avant d'ouvrir une boutique, puis le formulaire. La base revérifie chaque condition. */
async function Start() {
  const [session, status, { country }] = await Promise.all([getSession(), platformStatus(), currentCountry()]);
  if (session?.shop) redirect("/ma-boutique");
  const byPhone = status.code_channels.some((c) => c !== "email");
  const phone = session?.login?.startsWith("+") ? session.login : null;
  if (!phone && !byPhone) return <Notice>{t.sellPage.soon}</Notice>;
  if (!session) return <SellLogin />;
  if (!session.has_profile)
    return (
      <Link href="/connexion" className={btn.primary}>
        {t.sellPage.finishProfile}
      </Link>
    );
  if (!phone) return <Notice>{t.sellPage.needPhone}</Notice>;
  if (country.status !== "open") return <Notice>{t.sellPage.closed(inCountry(country.code, country.name))}</Notice>;

  const [markets, list] = await Promise.all([
    (await createClient()).rpc("market_list", { p_country: country.code }),
    categories(),
  ]);
  if (markets.error) throw new Error("markets_unavailable");
  const s = t.seller;
  return (
    <ActionForm action={openShop} submit={s.open}>
      <label className={field}>
        {s.name}
        <input name="name" required minLength={2} maxLength={80} autoComplete="organization" className={input} />
      </label>
      <CategorySelect categories={list} />
      <label className={field}>
        {s.market} ({country.name})
        <select name="marketId" className={input}>
          {markets.data.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}, {m.city}
            </option>
          ))}
          <option value="">{s.noMarket}</option>
        </select>
      </label>
      <label className={field}>
        {s.stall}
        <input name="stallLocation" maxLength={200} className={input} />
        <span className={hint}>{s.stallHint}</span>
      </label>
      <label className={field}>
        {s.whatsapp}
        <input name="whatsapp" type="tel" required maxLength={25} defaultValue={phone} className={input} />
        <span className={hint}>{s.whatsappHint}</span>
      </label>
    </ActionForm>
  );
}

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-[520px]">
      <Crumbs current={t.sellPage.title} />
      <h1 className={`${h1} mb-2`}>{t.sellPage.title}</h1>
      <p className="mb-4 leading-normal text-ardoise">{t.sellPage.text}</p>
      <ol className="mb-6 list-decimal pl-5 text-sm leading-relaxed">
        {t.sellPage.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <Suspense fallback={<span className="attente block h-72 rounded-2xl" />}>
        <Start />
      </Suspense>
    </div>
  );
}
