import type { Metadata } from "next";
import { saveIdentity, saveLocation, savePresentation } from "@/app/actions/seller";
import { LocationFields } from "@/components/location-fields";
import { ActionForm } from "@/components/seller-forms";
import { CategorySelect, field, hint, SellerPage } from "@/components/seller-pages";
import { h2, input } from "@/components/ui";
import { t } from "@/i18n";
import { createClient } from "@/lib/supabase/server";
import { categories, hours } from "@/server/catalog";
import { myLocation } from "@/server/location";
import type { MyShop } from "@/server/my-shop";

export const metadata: Metadata = { title: "Profil de la boutique – Gapin", robots: { index: false } };

async function Profile({ shop }: { shop: MyShop }) {
  const s = t.seller;
  const supabase = await createClient();
  const [markets, list, location] = await Promise.all([
    supabase.rpc("market_list", { p_country: shop.country_code }),
    categories(),
    myLocation(supabase, shop.id),
  ]);
  if (markets.error) throw new Error("markets_unavailable");
  return (
    <div className="flex max-w-[520px] flex-col gap-8">
      <section>
        <h2 className={h2}>{s.presentation}</h2>
        <ActionForm action={savePresentation} submit={s.save}>
          <label className={field}>
            {s.description}
            <textarea
              name="description"
              rows={4}
              maxLength={1000}
              defaultValue={shop.description ?? ""}
              className={`${input} h-auto py-2.5`}
            />
          </label>
          <CategorySelect categories={list} value={shop.main_category_id} />
          <label className={field}>
            {s.stall}
            <input name="stallLocation" maxLength={200} defaultValue={shop.stall_location ?? ""} className={input} />
            <span className={hint}>{s.stallHint}</span>
          </label>
          <label className={field}>
            {s.hours}
            <input name="hours" maxLength={120} defaultValue={hours(shop.opening_hours) ?? ""} className={input} />
            <span className={hint}>{s.hoursHint}</span>
          </label>
        </ActionForm>
      </section>
      {location && (
        <section className="border-t border-brume pt-6">
          <h2 className={h2}>{s.location.title}</h2>
          <p className="mb-4 text-sm leading-normal text-ardoise">{s.location.intro}</p>
          <ActionForm action={saveLocation} submit={s.save}>
            <LocationFields {...location} />
          </ActionForm>
        </section>
      )}
      <section className="border-t border-brume pt-6">
        <h2 className={h2}>{s.identityTitle}</h2>
        <p className="mb-4 text-sm leading-normal text-ardoise">{s.identityWarning}</p>
        <ActionForm action={saveIdentity} submit={s.save}>
          <label className={field}>
            {s.name}
            <input name="name" required minLength={2} maxLength={80} defaultValue={shop.shop_name} className={input} />
          </label>
          <label className={field}>
            {s.market}
            <select name="marketId" defaultValue={shop.market_id ?? ""} className={input}>
              {!shop.market_id && <option value="">{s.noMarket}</option>}
              {markets.data.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}, {m.city}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            {s.whatsapp}
            <input name="whatsapp" type="tel" maxLength={25} className={input} />
            <span className={hint}>{s.whatsappKeep(shop.whatsappEnd)}</span>
          </label>
        </ActionForm>
      </section>
    </div>
  );
}

export default function Page() {
  return <SellerPage title={t.seller.profileTitle} tab="profile" render={(shop) => <Profile shop={shop} />} />;
}
