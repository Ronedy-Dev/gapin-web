import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CardsSkeleton } from "@/components/cards";
import { PreviewBanner } from "@/components/preview-banner";
import { ShopView } from "@/components/shop-view";
import { t } from "@/i18n";
import { reportReasons } from "@/server/catalog";
import { myShop } from "@/server/my-shop";
import { previewOf } from "@/server/preview";

export const metadata: Metadata = { title: `${t.seller.preview.title} – Gapin`, robots: { index: false } };

async function Content() {
  const mine = await myShop();
  if (mine.blocked) redirect("/ma-boutique");
  const [{ shop }, reasons] = await Promise.all([previewOf(mine), reportReasons()]);
  const verified = mine.status === "verified";
  return (
    <>
      <PreviewBanner verified={verified} publicHref={`/b/${mine.slug}`} />
      <ShopView s={shop} reasons={reasons} preview unverified={!verified} />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<CardsSkeleton n={4} />}>
      <Content />
    </Suspense>
  );
}
