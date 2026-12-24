import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { addressContext, locationContext, openText, sealText } from "./fields";
import { fromDb } from "./http";
import { adminClient } from "./supabase-admin";

export type Location = { address: string; position: string };
type Row = { address_enc: string | null; location_enc: string | null };

const open = (sellerId: string, row: Row | undefined): Location => ({
  address: row?.address_enc ? openText(addressContext(sellerId), row.address_enc) : "",
  position: row?.location_enc ? openText(locationContext(sellerId), row.location_enc) : "",
});

/** Pour le vendeur lui-même ; `null` tant que la base n'a pas la migration. */
export async function myLocation(supabase: SupabaseClient<Database>, sellerId: string) {
  const { data, error } = await supabase.rpc("my_shop_location");
  return error ? null : open(sellerId, data[0]);
}

/** Pour l'équipe : droit vérifié et consultation inscrite au journal par la base. */
export async function staffLocation(supabase: SupabaseClient<Database>, sellerId: string) {
  const { data, error } = await supabase.rpc("open_shop_location", { p_seller: sellerId });
  if (error) throw fromDb(error);
  return open(sellerId, data[0]);
}

/** `userId` vient de la session vérifiée. Un champ vide efface la valeur. */
export async function saveShopLocation(userId: string, sellerId: string, { address, position }: Location) {
  const { error } = await adminClient().rpc("set_shop_location", {
    p_user: userId,
    p_address: (address ? sealText(addressContext(sellerId), address) : null) as string,
    p_location: (position ? sealText(locationContext(sellerId), position) : null) as string,
  });
  if (error) throw fromDb(error);
}
