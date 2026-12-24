import Link from "next/link";
import { Suspense } from "react";
import { Avatar, ProductCard } from "@/components/cards";
import { Gallery } from "@/components/gallery";
import { Bubble } from "@/components/icons";
import { ProductActions } from "@/components/product-actions";
import { ReportButton } from "@/components/report-button";
import { btn, cardBox, chip, h1, h2, productGrid, quiet } from "@/components/ui";
import { t } from "@/i18n";
import { price, rating } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import { hours, place, type Product } from "@/server/catalog";

/** La fiche telle qu'un client la voit. `preview` : aperçu du vendeur, sans gestes de client. */
export function ProductView({
  p,
  reasons,
  preview,
}: {
  p: Product;
  reasons: { id: number; label: string }[];
  preview?: boolean;
}) {
  const { seller } = p;
  const soldOut = p.status === "sold_out";
  const where = [place(seller), hours(seller.opening_hours)].filter(Boolean).join(". ");
  return (
    <>
      <div className="flex flex-wrap gap-7">
        <Gallery images={p.images} title={p.title} />
        <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-4">
          <div>
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              <span className={`${chip} border border-brume bg-nuage`}>{t.product.conditions[p.condition]}</span>
              <span className={`${chip} ${soldOut ? "bg-nuage text-ardoise" : "bg-menthe text-sapin"}`}>
                {soldOut ? t.product.soldOut : t.product.available}
              </span>
            </div>
            <h1 className={`${h1} leading-[1.2] break-words`}>{p.title}</h1>
            <p className="mt-1.5 text-sm text-ardoise">
              {p.rating_count ? t.product.rating(rating(p.rating_avg), p.rating_count) : t.product.noRating}
            </p>
            <p className="mt-3 font-titre text-3xl font-bold tabular-nums">{price(p.price, p.currency)}</p>
            {p.price != null && p.price_negotiable && <p className="text-sm text-ardoise">{t.product.negotiable}</p>}
          </div>
          {preview ? (
            <button type="button" disabled className={btn.contact}>
              <Bubble />
              {t.product.contact}
            </button>
          ) : (
            <Suspense fallback={<span className="attente h-14 rounded-full" />}>
              <ProductActions
                p={{
                  id: p.id,
                  title: p.title,
                  price: p.price,
                  currency: p.currency,
                  sizes: p.sizes,
                  sizeLabel: p.categories?.slug === "chaussures" ? t.product.shoeSize : t.product.size,
                  sellerId: seller.id,
                  sellerSlug: seller.slug,
                  url: siteUrl(`/p/${p.id}`),
                }}
              />
            </Suspense>
          )}
          {p.description && (
            <p className="text-[15px] leading-normal break-words whitespace-pre-line">{p.description}</p>
          )}
          <Link
            href={preview ? "/ma-boutique/apercu" : `/b/${seller.slug}`}
            className={`${cardBox} flex flex-col gap-2.5 p-4`}
          >
            <span className="flex items-center gap-3">
              <Avatar name={seller.shop_name} className="size-[52px] text-lg" />
              <span>
                <span className="block font-titre text-base font-semibold">{seller.shop_name}</span>
                <span className="text-[13px] text-ardoise">
                  {t.product.seller(seller.rating_count ? ` · ★ ${rating(seller.rating_avg)}` : "")}
                </span>
              </span>
            </span>
            {where && <span className="text-sm leading-[1.45]">{where}.</span>}
          </Link>
          {preview ? (
            <button type="button" disabled className={`${quiet} self-start`}>
              {t.product.report}
            </button>
          ) : (
            <Suspense>
              <ReportButton
                slug={seller.slug}
                type="product"
                target={p.id}
                about={t.report.product(p.title, seller.shop_name)}
                text={t.product.report}
                reasons={reasons}
              />
            </Suspense>
          )}
        </div>
      </div>
      <section aria-labelledby="av" className="mt-8">
        <h2 id="av" className={h2}>
          {t.product.reviews}
        </h2>
        {p.reviews.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
            {p.reviews.map((r) => (
              <article key={r.id} className="rounded-2xl bg-nuage p-4 text-sm leading-normal break-words">
                <h3 className="font-semibold">{t.product.review(r.author_name, r.rating)}</h3>
                {r.comment}
                {r.seller_reply && (
                  <p className="mt-2 border-l-2 border-trait pl-3 text-ardoise">
                    <span className="font-semibold">{t.product.reply} : </span>
                    {r.seller_reply}
                  </p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="text-ardoise">{t.product.noReviews}</p>
        )}
      </section>
      {p.same.length > 0 && (
        <section aria-labelledby="same" className="mt-8">
          <h2 id="same" className={h2}>
            {t.product.same}
          </h2>
          <div className={productGrid}>
            {p.same.map((c, i) => (
              <ProductCard key={c.id} p={c} index={i} wide href={preview && `/ma-boutique/apercu/${c.id}`} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
