import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CardsSkeleton } from "@/components/cards";
import { PreviewBanner } from "@/components/preview-banner";
import { ProductView } from "@/components/product-view";
import { t } from "@/i18n";
import { reportReasons } from "@/server/catalog";
import { myShop } from "@/server/my-shop";
import { previewOf } from "@/server/preview";

export const metadata: Metadata = { title: `${t.seller.preview.title} – Gapin`, robots: { index: false } };

async function Content({ params }: Pick<PageProps<"/ma-boutique/apercu/[id]">, "params">) {
  const mine = await myShop();
  if (mine.blocked) redirect("/ma-boutique");
  const [{ id }, { products }, reasons] = await Promise.all([params, previewOf(mine), reportReasons()]);
  const product = products.find((p) => p.id === id);
  if (!product) notFound();
  return (
    <>
      <PreviewBanner verified={mine.status === "verified"} publicHref={`/p/${product.id}`} />
      <ProductView p={product} reasons={reasons} preview />
    </>
  );
}

export default function Page({ params }: PageProps<"/ma-boutique/apercu/[id]">) {
  return (
    <Suspense fallback={<CardsSkeleton n={4} />}>
      <Content params={params} />
    </Suspense>
  );
}
