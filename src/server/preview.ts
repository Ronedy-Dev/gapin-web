import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Card, Product, Shop } from "./catalog";
import type { MyShop } from "./my-shop";

/*
 * La boutique du vendeur comme un client la verra, même avant vérification. Lue avec SES droits : la base
 * ne laisse voir une boutique non publiée qu'à son propriétaire. Masqués, retirés et supprimés sont écartés ici.
 */
export async function previewOf(shop: MyShop): Promise<{ shop: Shop; products: Product[] }> {
  const supabase = await createClient();
  const [seller, list] = await Promise.all([
    supabase.from("sellers").select("created_at, markets(name, cities(name))").eq("id", shop.id).single(),
    supabase
      .from("products")
      .select(
        `id, title, description, price, price_negotiable, currency, condition, sizes, status, rating_avg, rating_count,
         created_at, categories(slug, name), product_images(storage_key, position)`,
      )
      .eq("seller_id", shop.id)
      .in("status", ["active", "sold_out"])
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (seller.error || list.error) throw new Error("preview_unavailable");
  const reviews = await supabase
    .from("reviews")
    .select("id, product_id, author_name, rating, comment, seller_reply")
    .eq("seller_id", shop.id)
    .eq("status", "published")
    .order("created_at", { ascending: false });
  if (reviews.error) throw new Error("preview_unavailable");

  const images = (p: (typeof list.data)[number]) =>
    p.product_images.sort((a, b) => a.position - b.position).map((i) => i.storage_key);
  const cards: Card[] = list.data.map((p) => ({
    id: p.id,
    title: p.title,
    price: p.price,
    currency: p.currency,
    soldOut: p.status === "sold_out",
    image: images(p)[0] ?? null,
    shop: "",
    market: null,
    createdAt: p.created_at,
  }));
  const card: Shop = {
    ...shop,
    created_at: seller.data.created_at,
    markets: seller.data.markets,
    products_count: cards.length,
    products: cards,
  };
  return {
    shop: card,
    products: list.data.map((p) => ({
      ...p,
      images: images(p),
      seller: card,
      sellers: card,
      reviews: reviews.data.filter((r) => r.product_id === p.id).slice(0, 12),
      same: cards.filter((c) => c.id !== p.id).slice(0, 4),
    })),
  };
}
