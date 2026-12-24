import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type ReportGroup = {
  type: "seller" | "product" | "review";
  target: string;
  severity: number;
  upto: string;
  reports: { id: string; reason: string; comment: string | null; at: string }[];
  shop: { id: string; name: string; status: string } | null;
  product?: { title: string; status: string; image: string | null };
  review?: { rating: number; comment: string | null; status: string };
};

/** File des signalements ouverts, un bloc par cible, les plus graves et les plus signalées d'abord. */
export async function reportQueue(supabase: SupabaseClient<Database>, countries: string[]): Promise<ReportGroup[]> {
  const [open, reasons] = await Promise.all([
    supabase
      .from("reports")
      .select("id, target_type, target_id, reason_id, comment, created_at")
      .neq("status", "closed")
      .in("country_code", countries)
      .order("created_at")
      .limit(200),
    supabase.from("report_reasons").select("id, label, severity"),
  ]);
  if (open.error || reasons.error) throw new Error("reports_unavailable");
  const groups = new Map<string, ReportGroup>();
  for (const r of open.data) {
    const reason = reasons.data.find((x) => x.id === r.reason_id);
    const key = `${r.target_type}:${r.target_id}`;
    const group = groups.get(key) ?? {
      type: r.target_type as ReportGroup["type"],
      target: r.target_id,
      severity: 0,
      upto: r.created_at,
      reports: [],
      shop: null,
    };
    group.severity = Math.max(group.severity, reason?.severity ?? 0);
    group.upto = r.created_at;
    group.reports.push({ id: r.id, reason: reason?.label ?? "?", comment: r.comment, at: r.created_at });
    groups.set(key, group);
  }
  const all = [...groups.values()];
  const ids = (type: ReportGroup["type"]) => all.filter((g) => g.type === type).map((g) => g.target);
  const [products, reviews] = await Promise.all([
    supabase
      .from("products")
      .select("id, seller_id, title, status, product_images(storage_key, position)")
      .in("id", ids("product")),
    supabase.from("reviews").select("id, seller_id, rating, comment, status").in("id", ids("review")),
  ]);
  if (products.error || reviews.error) throw new Error("reports_unavailable");
  const shopOf = (g: ReportGroup) =>
    g.type === "seller"
      ? g.target
      : (g.type === "product" ? products.data : reviews.data).find((x) => x.id === g.target)?.seller_id;
  const shops = await supabase
    .from("sellers")
    .select("id, shop_name, status")
    .in(
      "id",
      all.map(shopOf).filter((id): id is string => !!id),
    );
  if (shops.error) throw new Error("reports_unavailable");
  for (const g of all) {
    const shop = shops.data.find((s) => s.id === shopOf(g));
    g.shop = shop ? { id: shop.id, name: shop.shop_name, status: shop.status } : null;
    const p = products.data.find((x) => g.type === "product" && x.id === g.target);
    if (p) {
      const image = [...p.product_images].sort((a, b) => a.position - b.position)[0]?.storage_key ?? null;
      g.product = { title: p.title, status: p.status, image };
    }
    g.review = reviews.data.find((x) => g.type === "review" && x.id === g.target);
  }
  return all.sort((a, b) => b.severity - a.severity || b.reports.length - a.reports.length);
}
