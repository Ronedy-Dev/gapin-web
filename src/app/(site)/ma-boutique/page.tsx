import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { SellerPage } from "@/components/seller-pages";
import { btn, chip, h2 } from "@/components/ui";
import { t } from "@/i18n";
import { firstDay, rating } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { MyShop } from "@/server/my-shop";

export const metadata: Metadata = { title: "Ma boutique – Gapin", robots: { index: false } };

const n = z.number();
const statsSchema = z.object({
  shop_views: n,
  product_views: n,
  contacts: n,
  favorites: n,
  new_followers: n,
  products: z.array(z.object({ id: z.string(), title: z.string(), views: n, contacts: n, favorites: n })),
});

async function basicStats(shopId: string, days: number) {
  const { data, error } = await (
    await createClient()
  )
    .from("seller_stats_daily")
    .select("contact_clicks, new_followers")
    .eq("seller_id", shopId)
    .gte("day", firstDay(days));
  if (error) throw new Error("shop_unavailable");
  return {
    contacts: data.reduce((total, d) => total + d.contact_clicks, 0),
    new_followers: data.reduce((total, d) => total + d.new_followers, 0),
  };
}

function ByProduct({ products }: { products: z.infer<typeof statsSchema>["products"] }) {
  const c = t.seller.columns;
  return (
    <section aria-labelledby="par-produit">
      <h2 id="par-produit" className={h2}>
        {t.seller.byProduct}
      </h2>
      {products.length === 0 ? (
        <p className="text-ardoise">{t.seller.byProductNone}</p>
      ) : (
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-trait text-ardoise">
              <th scope="col" className="py-2 pr-2 font-semibold">
                {c.product}
              </th>
              {[c.views, c.contacts, c.favorites].map((name) => (
                <th key={name} scope="col" className="w-px px-2 py-2 text-right font-semibold">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-brume">
                <th scope="row" className="py-1 pr-2 font-normal break-words">
                  <Link href={`/ma-boutique/produits/${p.id}`} className="inline-block py-2 underline">
                    {p.title}
                  </Link>
                </th>
                {[p.views, p.contacts, p.favorites].map((value, i) => (
                  <td key={i} className="px-2 text-right tabular-nums">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

async function Dashboard({ shop, searchParams }: { shop: MyShop } & Pick<PageProps<"/ma-boutique">, "searchParams">) {
  const days = (await searchParams).jours === "30" ? 30 : 7;
  const supabase = await createClient();
  const [detail, products] = await Promise.all([
    supabase.rpc("my_shop_stats", { p_days: days }),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("seller_id", shop.id)
      .is("deleted_at", null),
  ]);
  if (products.error) throw new Error("shop_unavailable");
  const s = t.seller;
  const status = s.statuses[shop.status];
  // Tant que la base n'a pas la migration 20261224000009, on garde les chiffres déjà disponibles
  const full = detail.error ? null : statsSchema.parse(detail.data);
  const basic = full ?? (await basicStats(shop.id, days));
  const figures = [
    ...(full
      ? ([
          [s.stats.shopViews, full.shop_views],
          [s.stats.productViews, full.product_views],
        ] as const)
      : []),
    [s.stats.contacts, basic.contacts],
    ...(full ? ([[s.stats.favorites, full.favorites]] as const) : []),
    [s.stats.followers, basic.new_followers],
    [s.stats.allFollowers, shop.followers_count],
    [s.stats.products, products.count ?? 0],
    [s.stats.rating, shop.rating_count ? `★ ${rating(shop.rating_avg)}` : "–"],
  ] as const;
  return (
    <div className="flex flex-col gap-5">
      <div
        className={`flex flex-col items-start gap-2 rounded-2xl p-4 leading-normal ${shop.status === "verified" ? "bg-menthe" : "bg-nuage"}`}
      >
        <p className="flex flex-wrap items-center gap-2 font-titre text-lg font-semibold break-words">
          {shop.shop_name}
          <span className={`${chip} border border-bleu`}>{status.label}</span>
        </p>
        <p>{status.text}</p>
        {shop.rejectionReason && shop.status !== "verified" && <p>{s.reason(shop.rejectionReason)}</p>}
        {(shop.status === "draft" || shop.status === "rejected") && (
          <Link href="/ma-boutique/verification" className={btn.green}>
            {s.verify}
          </Link>
        )}
        {shop.status === "verified" && (
          <Link href={`/b/${shop.slug}`} className={btn.navy}>
            {s.seeShop}
          </Link>
        )}
      </div>
      <nav aria-label={s.periodLabel} className="flex gap-2">
        {[7, 30].map((n) => (
          <Link
            key={n}
            href={n === 7 ? "/ma-boutique" : "/ma-boutique?jours=30"}
            scroll={false}
            aria-current={n === days ? "true" : undefined}
            className="flex h-11 items-center rounded-full border border-trait px-4 text-sm font-semibold aria-current:border-bleu aria-current:bg-bleu aria-current:text-white"
          >
            {s.period(n)}
          </Link>
        ))}
      </nav>
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
        {figures.map(([name, value]) => (
          <div key={name} className="flex flex-col-reverse rounded-2xl border border-brume p-4">
            <dt className="text-sm text-ardoise">{name}</dt>
            <dd className="font-titre text-2xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {full && <ByProduct products={full.products} />}
    </div>
  );
}

export default function Page({ searchParams }: PageProps<"/ma-boutique">) {
  return (
    <SellerPage
      title={t.seller.title}
      tab="home"
      render={(shop) => <Dashboard shop={shop} searchParams={searchParams} />}
    />
  );
}
