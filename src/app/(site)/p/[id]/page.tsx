import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductView } from "@/components/product-view";
import { TrackView } from "@/components/track-view";
import { Crumbs } from "@/components/ui";
import { t } from "@/i18n";
import { price } from "@/lib/format";
import { place, product, reportReasons } from "@/server/catalog";

type Props = PageProps<"/p/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await product((await params).id);
  if (!p) return { title: t.notFound.title, robots: { index: false } };
  const text = `${price(p.price, p.currency)} · ${p.seller.shop_name}, ${place(p.seller)}`;
  return {
    title: `${p.title} – Gapin`,
    description: text,
    openGraph: { title: p.title, description: text, siteName: "Gapin", locale: "fr_FR" },
  };
}

async function Content({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const [p, reasons] = await Promise.all([product(id), reportReasons()]);
  if (!p) notFound();
  const { seller } = p;
  return (
    <>
      <Crumbs
        items={p.categories ? [{ href: `/recherche?categorie=${p.categories.slug}`, name: p.categories.name }] : []}
        current={p.title}
      />
      <Suspense>
        <TrackView kind="products" id={p.id} shopSlug={seller.slug} />
      </Suspense>
      <ProductView p={p} reasons={reasons} />
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label={t.loading} className="flex flex-wrap gap-7 pt-12">
          <span className="attente aspect-square flex-[1_1_360px] rounded-[20px]" />
          <span className="attente h-72 flex-[1_1_400px] rounded-[20px]" />
        </div>
      }
    >
      <Content params={params} />
    </Suspense>
  );
}
