import type { Metadata } from "next";
import Link from "next/link";
import { SellerPage } from "@/components/seller-pages";
import { btn, chip } from "@/components/ui";
import { t } from "@/i18n";
import { firstDay, rating } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { MyShop } from "@/server/my-shop";

export const metadata: Metadata = { title: "Ma boutique – Gapin", robots: { index: false } };

async function Dashboard({ shop, searchParams }: { shop: MyShop } & Pick<PageProps<"/ma-boutique">, "searchParams">) {
  const days = (await searchParams).jours === "30" ? 30 : 7;
  const supabase = await createClient();
  const since = firstDay(days);
  const [stats, products] = await Promise.all([
    supabase
      .from("seller_stats_daily")
      .select("contact_clicks, new_followers")
      .eq("seller_id", shop.id)
      .gte("day", since),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("seller_id", shop.id)
      .is("deleted_at", null),
  ]);
  if (stats.error || products.error) throw new Error("shop_unavailable");
  const s = t.seller;
  const status = s.statuses[shop.status];
  const total = (key: "contact_clicks" | "new_followers") => stats.data.reduce((n, d) => n + d[key], 0);
  const figures = [
    [s.stats.contacts, total("contact_clicks")],
    [s.stats.followers, total("new_followers")],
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
