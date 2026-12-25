import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { recordConsent } from "./consent";
import { hashOf, sealText, toBytea, whatsappContext } from "./fields";
import { ApiError, fromDb } from "./http";
import { adminClient } from "./supabase-admin";

/** La boutique de l'utilisateur connecté (la base ne renvoie que la sienne). */
export async function myShopId(supabase: SupabaseClient<Database>): Promise<string> {
  const { data, error } = await supabase.rpc("my_shop");
  if (error) throw fromDb(error);
  const shop = data[0];
  if (!shop) throw new ApiError(404, "no_shop");
  return shop.seller_id;
}

type NewShop = {
  name: string;
  country: string;
  marketId?: string | null;
  stallLocation?: string | null;
  whatsapp: string;
  categoryId?: string | null;
};

/** `userId` vient de la session vérifiée, jamais d'un formulaire : la fonction de base est réservée au serveur. */
export async function createShop(userId: string, input: NewShop, rulesVersion: string): Promise<string> {
  await recordConsent(userId, "seller_rules", rulesVersion); // la base refuse une boutique sans cet accord
  const id = randomUUID(); // choisi ici : le numéro chiffré est lié à cette boutique
  const { error } = await adminClient().rpc("create_my_shop", {
    p_user: userId,
    p_id: id,
    p_name: input.name,
    p_country: input.country,
    p_market: (input.marketId ?? null) as string,
    p_stall: (input.stallLocation ?? null) as string,
    p_whatsapp: sealText(whatsappContext(id), input.whatsapp),
    p_whatsapp_hmac: toBytea(hashOf("phone", input.whatsapp)),
    p_category: (input.categoryId ?? null) as string,
  });
  if (error) throw fromDb(error);
  return id;
}

/** `sellerId` doit être la boutique de `userId` (la base le revérifie). */
export async function changeShop(
  userId: string,
  sellerId: string,
  input: { name?: string; marketId?: string; whatsapp?: string },
): Promise<void> {
  const { error } = await adminClient().rpc("change_shop_identity", {
    p_user: userId,
    p_name: (input.name ?? null) as string,
    p_market: (input.marketId ?? null) as string,
    p_whatsapp: (input.whatsapp ? sealText(whatsappContext(sellerId), input.whatsapp) : null) as string,
    p_whatsapp_hmac: (input.whatsapp ? toBytea(hashOf("phone", input.whatsapp)) : null) as string,
  });
  if (error) throw fromDb(error);
}
