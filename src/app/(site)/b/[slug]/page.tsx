import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar, CardsSkeleton, ProductCard } from "@/components/cards";
import { FollowButton, followStyle } from "@/components/follow-button";
import { ReportButton } from "@/components/report-button";
import { TrackView } from "@/components/track-view";
import { chip, Crumbs, h2, Notice, productGrid } from "@/components/ui";
import { t } from "@/i18n";
import { monthYear, rating } from "@/lib/format";
import { hours, place, reportReasons, shop } from "@/server/catalog";

type Props = PageProps<"/b/[slug]">;
const read = async (slug: string) => (/^[a-z0-9-]{1,120}$/.test(slug) ? shop(slug) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await read((await params).slug);
  if (!s) return { title: t.notFound.title, robots: { index: false } };
  return {
    title: `${s.shop_name} – Gapin`,
    description: place(s) || t.homePage.intro,
    openGraph: { title: s.shop_name, description: place(s), siteName: "Gapin", locale: "fr_FR" },
  };
}

async function Content({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const [s, reasons] = await Promise.all([read(slug), reportReasons()]);
  if (!s) notFound();
  return (
    <>
      <Suspense>
        <TrackView kind="shops" id={s.id} shopSlug={s.slug} />
      </Suspense>
      <Crumbs current={s.shop_name} />
      <section className="flex flex-wrap items-start gap-5 rounded-[20px] border border-brume p-[clamp(18px,3vw,28px)]">
        <Avatar name={s.shop_name} className="size-[84px] text-[28px]" />
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
          <h1 className="font-titre text-[clamp(24px,3vw,30px)] font-bold break-words">{s.shop_name}</h1>
          <p className="flex flex-wrap gap-1.5">
            <span className={`${chip} bg-menthe text-sapin`}>{t.shop.verified}</span>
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
          <Suspense
            fallback={<span className={`${followStyle} flex items-center justify-center`}>{t.shop.follow}</span>}
          >
            <FollowButton sellerId={s.id} />
            <ReportButton
              type="seller"
              target={s.id}
              about={t.report.seller(s.shop_name)}
              text={t.shop.report}
              reasons={reasons}
            />
          </Suspense>
        </div>
      </section>
      <h2 className={`${h2} mt-7`}>{t.shop.list(s.products_count)}</h2>
      {s.products.length ? (
        <div className={productGrid}>
          {s.products.map((p, i) => (
            <ProductCard key={p.id} p={p} index={i} note={p.soldOut ? t.product.soldOut : t.product.available} />
          ))}
        </div>
      ) : (
        <Notice>{t.shop.empty}</Notice>
      )}
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="pt-12">
          <span className="attente mb-8 block h-40 rounded-[20px]" />
          <CardsSkeleton n={4} />
        </div>
      }
    >
      <Content params={params} />
    </Suspense>
  );
}
