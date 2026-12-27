import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { idNumberContext, openText, whatsappContext } from "./fields";
import { openIdentity, SIDES } from "./identity";

const card = z.object({
  id: z.string(),
  shop_name: z.string(),
  status: z.enum(["draft", "pending", "verified", "rejected", "suspended", "banned"]),
  country_code: z.string(),
  market_id: z.string().nullable(),
  stall_location: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  deleted_at: z.string().nullable(),
  rejection_reason: z.string().nullable(),
  reports_open: z.number(),
  phone_verified: z.boolean().optional(), // absent tant que la migration 20261224000010 n’est pas posée
  identity: z
    .object({
      type: z.string(),
      expiry: z.string().nullable(),
      submitted_at: z.string(),
      decision: z.string().nullable(),
    })
    .nullable(),
  history: z.array(
    z.object({ action: z.string(), reason: z.string().nullable(), at: z.string(), by: z.string().nullable() }),
  ),
});

/** Fiche d'une boutique ; `null` si elle n'existe pas ou n'est pas dans les pays du membre. */
export async function sellerCard(supabase: SupabaseClient<Database>, sellerId: string) {
  if (!z.guid().safeParse(sellerId).success) return null;
  const { data, error } = await supabase.rpc("seller_card", { p_seller: sellerId });
  return error || !data ? null : card.parse(data);
}

/** Pièce en clair. Chaque appel est inscrit au journal par la base. */
export async function identityDetails(supabase: SupabaseClient<Database>, sellerId: string) {
  const identity = await openIdentity(supabase, sellerId);
  return {
    number: openText(idNumberContext(sellerId), identity.id_number_enc),
    whatsapp: identity.whatsapp_enc ? openText(whatsappContext(sellerId), identity.whatsapp_enc) : null,
    sides: SIDES.filter((side) => identity[`${side}_key`]),
  };
}
