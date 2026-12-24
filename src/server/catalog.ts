import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife } from "next/cache";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";

/*
 * Lectures publiques, faites avec les droits d'un simple visiteur : la base ne renvoie que ce qui est en ligne.
 * Gardées une minute par le serveur : des centaines de visites ne coûtent qu'une lecture. Une boutique suspendue
 * disparaît donc en 4 minutes au plus ; la contacter est refusé tout de suite.
 */
const SHORT = { stale: 60, revalidate: 60, expire: 240 };

function db() {
  const { url, publishableKey } = publicEnv();
  return createClient<Database>(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
function rows<T>({ data, error }: { data: T | null; error: { code?: string } | null }): T {
  if (error || data === null) throw new Error(`catalog_${error?.code ?? "empty"}`);
  return data;
}

export type Country = { code: string; name: string; currency: string; status: string };
export type Card = {
  id: string;
  title: string;
  price: number | null;
  currency: string;
  soldOut: boolean;
  image: string | null;
  shop: string;
  market: string | null;
  createdAt: string;
};
export type ShopCard = {
  id: string;
  slug: string;
  name: string;
  market: string | null;
  products: number;
  rating: number;
  ratings: number;
};

export async function countries(): Promise<Country[]> {
  "use cache";
  cacheLife(SHORT);
  const list = rows(await db().from("countries").select("code, name, currency, status").order("name"));
  // Les pays ouverts d'abord, comme sur les maquettes
  return list.sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
}

export async function categories() {
  "use cache";
  cacheLife(SHORT);
  return rows(await db().from("categories").select("id, slug, name").is("parent_id", null).order("position"));
}

const SHOP_CARD = "id, slug, shop_name, products_count, rating_avg, rating_count, markets(name)" as const;
type ShopRow = {
  id: string;
  slug: string;
  shop_name: string;
  products_count: number;
  rating_avg: number;
  rating_count: number;
  markets: { name: string } | null;
};
export const toShopCard = (s: ShopRow): ShopCard => ({
  id: s.id,
  slug: s.slug,
  name: s.shop_name,
  market: s.markets?.name ?? null,
  products: s.products_count,
  rating: s.rating_avg,
  ratings: s.rating_count,
});

export async function home(country: string) {
  "use cache";
  cacheLife(SHORT);
  const client = db();
  const [featured, latest, markets] = await Promise.all([
    client
      .from("featured_sellers")
      .select(`position, sellers!inner(${SHOP_CARD})`)
      .eq("country_code", country)
      .order("position")
      .limit(10),
    client.rpc("search_products", { p_country: country, p_limit: 8 }),
    client.rpc("market_list", { p_country: country }),
  ]);
  return {
    featured: rows(featured).map((f) => toShopCard(f.sellers as unknown as ShopRow)),
    latest: rows(latest).map(toCard),
    markets: rows(markets),
  };
}

type SearchRow = Database["public"]["Functions"]["search_products"]["Returns"][number];
const toCard = (p: SearchRow): Card => ({
  id: p.id,
  title: p.title,
  price: p.price,
  currency: p.currency,
  soldOut: p.status === "sold_out",
  image: p.image_key,
  shop: p.shop_name,
  market: p.market_name,
  createdAt: p.created_at,
});

export const PAGE_SIZE = 24;
export type Search = {
  country: string;
  query?: string;
  category?: string;
  market?: string;
  sort: "recent" | "price_asc" | "price_desc";
  after?: { id: string; at: string; price: number | null };
};

export async function search(s: Search) {
  "use cache";
  cacheLife(SHORT);
  const client = db();
  const [cats, markets] = await Promise.all([
    categories(),
    client.rpc("market_list", { p_country: s.country }).then(rows),
  ]);
  const category = s.category ? cats.find((c) => c.slug === s.category) : undefined;
  const market = s.market ? markets.find((m) => m.slug === s.market) : undefined;
  if ((s.category && !category) || (s.market && !market)) return null;
  const [summary, found] = await Promise.all([
    client.rpc("search_summary", { p_country: s.country, p_query: s.query, p_category: category?.id }).then(rows),
    client
      .rpc("search_products", {
        p_country: s.country,
        p_query: s.query,
        p_category: category?.id,
        p_market: market?.id,
        p_sort: s.sort,
        p_limit: PAGE_SIZE + 1,
        p_after_id: s.after?.id,
        p_after_at: s.after?.at,
        p_after_price: s.after?.price ?? undefined,
      })
      .then(rows),
  ]);
  const places = summary.filter((m) => m.slug);
  return {
    category: category?.name ?? null,
    market: market?.name ?? null,
    total: (market ? summary.filter((m) => m.slug === market.slug) : summary).reduce((n, m) => n + m.products, 0),
    markets: places.map((m) => ({ slug: m.slug, name: m.name })),
    products: found.slice(0, PAGE_SIZE).map(toCard),
    more: found.length > PAGE_SIZE,
  };
}

export async function product(id: string) {
  "use cache";
  cacheLife(SHORT);
  if (!z.guid().safeParse(id).success) return null;
  const client = db();
  const p = (
    await client
      .from("products")
      .select(
        `id, title, description, price, price_negotiable, currency, condition, sizes, status, rating_avg, rating_count, created_at,
         categories(slug, name), product_images(storage_key, position),
         sellers!inner(id, slug, shop_name, rating_avg, rating_count, stall_location, opening_hours, country_code, markets(name, cities(name)))`,
      )
      .eq("id", id)
      .maybeSingle()
  ).data;
  if (!p) return null;
  const [reviews, same] = await Promise.all([
    client
      .from("reviews")
      .select("id, author_name, rating, comment, seller_reply")
      .eq("product_id", id)
      .order("created_at", { ascending: false })
      .limit(12)
      .then(rows),
    shopProducts(p.sellers.id, 5),
  ]);
  return {
    ...p,
    images: p.product_images.sort((a, b) => a.position - b.position).map((i) => i.storage_key),
    seller: p.sellers,
    reviews,
    same: same.filter((x) => x.id !== id).slice(0, 4),
  };
}
export type Product = NonNullable<Awaited<ReturnType<typeof product>>>;

async function shopProducts(sellerId: string, limit: number): Promise<Card[]> {
  const list = rows(
    await db()
      .from("products")
      .select("id, title, price, currency, status, created_at, product_images(storage_key, position)")
      .eq("seller_id", sellerId)
      .in("status", ["active", "sold_out"])
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  return list.map((p) => ({
    id: p.id,
    title: p.title,
    price: p.price,
    currency: p.currency,
    soldOut: p.status === "sold_out",
    image: p.product_images.sort((a, b) => a.position - b.position)[0]?.storage_key ?? null,
    shop: "",
    market: null,
    createdAt: p.created_at,
  }));
}

export async function shop(slug: string) {
  "use cache";
  cacheLife(SHORT);
  const s = (
    await db()
      .from("sellers")
      .select(
        "id, slug, shop_name, description, stall_location, opening_hours, rating_avg, rating_count, followers_count, products_count, created_at, country_code, markets(name, cities(name))",
      )
      .eq("slug", slug)
      .eq("status", "verified")
      .maybeSingle()
  ).data;
  return s && { ...s, products: await shopProducts(s.id, 100) };
}

export type Shop = NonNullable<Awaited<ReturnType<typeof shop>>>;

export async function reportReasons() {
  "use cache";
  cacheLife(SHORT);
  return rows(await db().from("report_reasons").select("id, label").order("id"));
}

/** « Marché de Mont-Bouët, Libreville · allée 4, étal 27 » */
export function place(s: {
  stall_location: string | null;
  markets: { name: string; cities: { name: string } | null } | null;
}) {
  const market = s.markets && [s.markets.name, s.markets.cities?.name].filter(Boolean).join(", ");
  return [market, s.stall_location].filter(Boolean).join(" · ");
}
/** Horaires saisis en texte libre par le vendeur (« Lun-sam, 7 h - 18 h ») */
export const hours = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

const inOrder = <T extends { id: string }>(ids: string[], list: T[]) =>
  list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

/** Produits encore en ligne parmi ces identifiants (favoris), les 100 derniers. */
export async function cardsOf(ids: string[]): Promise<Card[]> {
  if (!ids.length) return [];
  const list = rows(
    await db()
      .from("products")
      .select(
        "id, title, price, currency, status, created_at, product_images(storage_key, position), sellers!inner(shop_name, markets(name))",
      )
      .in("id", ids.slice(0, 100)),
  );
  return inOrder(
    ids,
    list.map((p) => ({
      id: p.id,
      title: p.title,
      price: p.price,
      currency: p.currency,
      soldOut: p.status === "sold_out",
      image: p.product_images.sort((a, b) => a.position - b.position)[0]?.storage_key ?? null,
      shop: p.sellers.shop_name,
      market: p.sellers.markets?.name ?? null,
      createdAt: p.created_at,
    })),
  );
}

export async function shopCardsOf(ids: string[]): Promise<ShopCard[]> {
  if (!ids.length) return [];
  const list = rows(await db().from("sellers").select(SHOP_CARD).in("id", ids.slice(0, 100)));
  return inOrder(ids, list.map(toShopCard));
}
