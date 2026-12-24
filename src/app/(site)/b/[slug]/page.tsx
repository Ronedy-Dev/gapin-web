import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardsSkeleton } from "@/components/cards";
import { ShopView } from "@/components/shop-view";
import { TrackView } from "@/components/track-view";
import { Crumbs } from "@/components/ui";
import { t } from "@/i18n";
import { place, reportReasons, shop } from "@/server/catalog";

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
      <ShopView s={s} reasons={reasons} />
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
