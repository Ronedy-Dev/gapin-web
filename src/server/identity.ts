import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { z } from "zod";
import { ApiError, fromDb } from "./http";

export type Identity = {
  id_type: string;
  id_number_enc: string;
  id_expiry: string | null;
  front_key: string;
  back_key: string | null;
  selfie_key: string;
  decision: string | null;
  whatsapp_enc: string;
};

/** La base exige le droit « ids », le pays du vendeur et la double authentification, et journalise CHAQUE appel. */
export async function openIdentity(supabase: SupabaseClient<Database>, sellerId: string): Promise<Identity> {
  const { data, error } = await supabase.rpc("open_identity", { p_seller: z.uuid().parse(sellerId) });
  if (error) throw fromDb(error);
  const row = (data as Identity[])[0];
  if (!row) throw new ApiError(404, "not_found");
  return row;
}
