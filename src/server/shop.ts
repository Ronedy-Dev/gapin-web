import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { ApiError, fromDb } from "./http";

/** La boutique de l'utilisateur connecté (la base ne renvoie que la sienne). */
export async function myShopId(supabase: SupabaseClient<Database>): Promise<string> {
  const { data, error } = await supabase.rpc("my_shop");
  if (error) throw fromDb(error);
  const shop = data[0];
  if (!shop) throw new ApiError(404, "no_shop");
  return shop.seller_id;
}
