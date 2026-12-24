import type { Metadata } from "next";
import { ProductForm } from "@/components/product-form";
import { SellerPage } from "@/components/seller-pages";
import { t } from "@/i18n";

export const metadata: Metadata = { title: "Nouveau produit – Gapin", robots: { index: false } };

export default function Page() {
  return (
    <SellerPage
      title={t.seller.products.newTitle}
      tab="products"
      render={(shop) => (
        <div className="max-w-[520px]">
          <ProductForm currency={shop.country.currency} />
        </div>
      )}
    />
  );
}
