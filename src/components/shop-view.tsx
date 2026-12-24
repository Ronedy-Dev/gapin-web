import { Suspense } from "react";
import { Avatar, ProductCard } from "@/components/cards";
import { FollowButton, followStyle } from "@/components/follow-button";
import { ReportButton } from "@/components/report-button";
import { chip, h2, Notice, productGrid, quiet } from "@/components/ui";
import { t } from "@/i18n";
import { monthYear, rating } from "@/lib/format";
import { hours, place, type Shop } from "@/server/catalog";

/** La boutique telle qu'un client la voit. `preview` : aperçu du vendeur, sans gestes de client. */
export function ShopView({
  s,
  reasons,
  preview,
  unverified,
}: {
  s: Shop;
  reasons: { id: number; label: string }[];
  preview?: boolean;
  unverified?: boolean;
}) {
  return (
    <>
      <section className="flex flex-wrap items-start gap-5 rounded-[20px] border border-brume p-[clamp(18px,3vw,28px)]">
        <Avatar name={s.shop_name} className="size-[84px] text-[28px]" />
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
          <h1 className="font-titre text-[clamp(24px,3vw,30px)] font-bold break-words">{s.shop_name}</h1>
          <p className="flex flex-wrap gap-1.5">
            <span className={`${chip} ${unverified ? "bg-nuage" : "bg-menthe text-sapin"}`}>
              {unverified ? t.seller.preview.unverified : t.shop.verified}
            </span>
            <span className={`${chip} bg-nuage`}>
              {s.rating_count ? t.product.rating(rating(s.rating_avg), s.rating_count) : t.product.noRating}
            </span>
            <span className={`${chip} bg-nuage`}>{t.shop.since(monthYear(s.created_at))}</span>
          </p>
          <p className="text-[15px] leading-normal">{place(s)}</p>
          {s.description && <p className="text-[15px] leading-normal whitespace-pre-line">{s.description}</p>}
          <p className="text-sm text-ardoise">
            {[hours(s.opening_hours), t.shop.followers(s.followers_count)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          {preview ? (
            <>
              <button type="button" disabled className={followStyle}>
                {t.shop.follow}
              </button>
              <button type="button" disabled className={`${quiet} self-start`}>
                {t.shop.report}
              </button>
            </>
          ) : (
            <Suspense
              fallback={<span className={`${followStyle} flex items-center justify-center`}>{t.shop.follow}</span>}
            >
              <FollowButton sellerId={s.id} slug={s.slug} />
              <ReportButton
                slug={s.slug}
                type="seller"
                target={s.id}
                about={t.report.seller(s.shop_name)}
                text={t.shop.report}
                reasons={reasons}
              />
            </Suspense>
          )}
        </div>
      </section>
      <h2 className={`${h2} mt-7`}>{t.shop.list(s.products_count)}</h2>
      {s.products.length ? (
        <div className={productGrid}>
          {s.products.map((p, i) => (
            <ProductCard
              key={p.id}
              p={p}
              index={i}
              href={preview && `/ma-boutique/apercu/${p.id}`}
              note={p.soldOut ? t.product.soldOut : t.product.available}
            />
          ))}
        </div>
      ) : (
        <Notice>{t.shop.empty}</Notice>
      )}
    </>
  );
}
