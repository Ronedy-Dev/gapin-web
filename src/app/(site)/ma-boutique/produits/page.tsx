import type { Metadata } from "next";
import Link from "next/link";
import { deleteProduct, setProductStatus } from "@/app/actions/seller";
import { Photo } from "@/components/photo";
import { ActionButton, DeleteButton } from "@/components/seller-forms";
import { NextStep, SellerPage } from "@/components/seller-pages";
import { btn, chip, Notice, textLink } from "@/components/ui";
import { t } from "@/i18n";
import { firstDay, price } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { MyShop } from "@/server/my-shop";

export const metadata: Metadata = { title: "Mes produits – Gapin", robots: { index: false } };

async function Products({ shop }: { shop: MyShop }) {
  const supabase = await createClient();
  const since = firstDay(30);
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, title, price, currency, status, product_images(storage_key, position), product_stats_daily(day, contacts)",
    )
    .eq("seller_id", shop.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error("products_unavailable");
  const p = t.seller.products;
  const used = data.filter((x) => x.status !== "removed").length;
  const full = used >= shop.country.product_quota;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">{p.count(used, shop.country.product_quota)}</p>
        {!full && (
          <Link href="/ma-boutique/produits/nouveau" className={btn.green}>
            {p.add}
          </Link>
        )}
      </div>
      {full && <Notice>{p.full}</Notice>}
      {shop.status !== "verified" && (
        <Notice>
          <div className="flex flex-col items-start gap-2">
            <p className="font-semibold">{p.hiddenShop}</p>
            <NextStep shop={shop} />
          </div>
        </Notice>
      )}
      {!data.length && <Notice>{p.empty}</Notice>}
      <ul className="flex flex-col gap-3">
        {data.map((x) => {
          const cover = x.product_images.sort((a, b) => a.position - b.position)[0]?.storage_key ?? null;
          const contacts = x.product_stats_daily.filter((d) => d.day >= since).reduce((n, d) => n + d.contacts, 0);
          const removed = x.status === "removed";
          // « En ligne » ne vaut que si la boutique est visible
          const unseen = x.status === "active" && shop.status !== "verified";
          return (
            <li key={x.id} className="flex flex-col gap-3 rounded-2xl border border-brume p-3">
              <div className="flex gap-3">
                <span className="w-20 flex-none">
                  <Photo image={cover} alt="" sizes="80px" className="aspect-square rounded-xl" />
                </span>
                <div className="flex min-w-0 flex-col items-start gap-1">
                  {shop.status === "verified" && (x.status === "active" || x.status === "sold_out") ? (
                    <Link href={`/p/${x.id}`} className={`${textLink} font-semibold break-words`}>
                      {x.title}
                    </Link>
                  ) : (
                    <span className="font-semibold break-words">{x.title}</span>
                  )}
                  <span className="font-titre font-bold tabular-nums">{price(x.price, x.currency)}</span>
                  <span className={`${chip} ${x.status === "active" && !unseen ? "bg-menthe text-sapin" : "bg-nuage"}`}>
                    {unseen ? p.unseen : p.statuses[x.status]}
                  </span>
                  <span className="text-[13px] text-ardoise">{p.contacts(contacts)}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!removed && (
                  <>
                    <Link href={`/ma-boutique/produits/${x.id}`} className={btn.outline}>
                      {p.edit}
                    </Link>
                    {x.status !== "active" && (
                      <ActionButton action={setProductStatus.bind(null, x.id, "active")} label={p.show} />
                    )}
                    {x.status === "active" && (
                      <ActionButton action={setProductStatus.bind(null, x.id, "sold_out")} label={p.soldOut} />
                    )}
                    {x.status !== "hidden" && (
                      <ActionButton action={setProductStatus.bind(null, x.id, "hidden")} label={p.hide} />
                    )}
                  </>
                )}
                <DeleteButton action={deleteProduct.bind(null, x.id)} name={x.title} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Page() {
  return <SellerPage title={t.seller.tabs.products} tab="products" render={(shop) => <Products shop={shop} />} />;
}
