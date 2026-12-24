import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PhotoManager } from "@/components/photo-manager";
import { ProductForm } from "@/components/product-form";
import { SellerPage } from "@/components/seller-pages";
import { t } from "@/i18n";
import { createClient } from "@/lib/supabase/server";
import type { MyShop } from "@/server/my-shop";

export const metadata: Metadata = { title: "Modifier le produit – Gapin", robots: { index: false } };

async function Edit({ shop, params }: { shop: MyShop } & Pick<PageProps<"/ma-boutique/produits/[id]">, "params">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const { data, error } = await (
    await createClient()
  )
    .from("products")
    .select(
      "id, title, category_id, price, price_negotiable, condition, sizes, colors, description, product_images(id, storage_key, position)",
    )
    .eq("id", id)
    .eq("seller_id", shop.id) // un produit d'une autre boutique n'existe pas ici
    .is("deleted_at", null)
    .neq("status", "removed")
    .maybeSingle();
  if (error) throw new Error("product_unavailable");
  if (!data) notFound();
  return (
    <div className="flex max-w-[520px] flex-col gap-8">
      <PhotoManager
        productId={data.id}
        title={data.title}
        images={data.product_images
          .sort((a, b) => a.position - b.position)
          .map((i) => ({ id: i.id, key: i.storage_key }))}
      />
      <ProductForm product={data} currency={shop.country.currency} />
    </div>
  );
}

export default function Page({ params }: PageProps<"/ma-boutique/produits/[id]">) {
  return (
    <SellerPage
      title={t.seller.products.editTitle}
      tab="products"
      render={(shop) => <Edit shop={shop} params={params} />}
    />
  );
}
