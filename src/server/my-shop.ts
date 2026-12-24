import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { signInTo } from "@/lib/space";
import { createClient } from "@/lib/supabase/server";
import { openText, whatsappContext } from "./fields";
import { getSession } from "./session";

/**
 * La boutique du compte connecté, pour les pages « Ma boutique ».
 * `blocked` : suspendue ou bannie, la base ne permet plus rien.
 */
export const myShop = cache(async () => {
  const session = await getSession();
  if (!session?.has_profile) redirect(signInTo("seller"));
  if (!session.shop) redirect("/vendre");
  if (session.space !== "seller") redirect(signInTo("seller"));
  if (session.shop.status === "suspended" || session.shop.status === "banned") return { blocked: true as const };

  const supabase = await createClient();
  const mine = await supabase.rpc("my_shop");
  const row = mine.data?.[0];
  if (mine.error || !row) throw new Error("shop_unavailable");
  const { data, error } = await supabase
    .from("sellers")
    .select(
      "id, slug, shop_name, status, description, stall_location, opening_hours, main_category_id, market_id, country_code, rating_avg, rating_count, followers_count, markets(name), countries!sellers_country_code_fkey(product_quota, currency, accepted_id_types)",
    )
    .eq("id", row.seller_id)
    .single();
  if (error || !data.countries) throw new Error("shop_unavailable");
  return {
    blocked: false as const,
    ...data,
    country: data.countries,
    rejectionReason: row.rejection_reason,
    // Seuls les deux derniers chiffres sortent du serveur : aucun numéro de vendeur n'est écrit dans une page
    whatsappEnd: openText(whatsappContext(data.id), row.whatsapp_enc).slice(-2),
  };
});
export type MyShop = Extract<Awaited<ReturnType<typeof myShop>>, { blocked: false }>;
