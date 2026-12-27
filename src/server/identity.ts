import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { z } from "zod";
import { decrypt } from "./crypto";
import { serverEnv } from "./env";
import { fileContext } from "./fields";
import { ApiError, fromDb } from "./http";
import { adminClient } from "./supabase-admin";

export type Identity = {
  id_type: string;
  id_number_enc: string;
  id_expiry: string | null;
  front_key: string;
  back_key: string | null;
  selfie_key: string;
  decision: string | null;
  whatsapp_enc: string | null; // effacé après la fermeture de la boutique
};

/** La base exige le droit « ids », le pays du vendeur et la double authentification, et journalise CHAQUE appel. */
export async function openIdentity(supabase: SupabaseClient<Database>, sellerId: string): Promise<Identity> {
  const { data, error } = await supabase.rpc("open_identity", { p_seller: z.uuid().parse(sellerId) });
  if (error) throw fromDb(error);
  const row = (data as Identity[])[0];
  if (!row) throw new ApiError(404, "not_found");
  return row;
}

/**
 * Envoi des pièces : fermé en ligne tant que les textes légaux et le test d'intrusion ne sont pas faits.
 * Toujours ouvert sur la base locale ; en ligne, seulement avec la variable IDENTITY_UPLOAD=on.
 */
export function identityOpen(): boolean {
  if (process.env.IDENTITY_UPLOAD === "on") return true;
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
}

export const SIDES = ["front", "back", "selfie"] as const;

/** Déchiffrée à la volée, jamais mise en cache, jamais d'URL de stockage. */
export async function identityImage(supabase: SupabaseClient<Database>, sellerId: string, side: string) {
  const known = SIDES.find((s) => s === side);
  if (!known) throw new ApiError(404, "not_found");
  const identity = await openIdentity(supabase, sellerId);
  const key = identity[`${known}_key`];
  if (!key) throw new ApiError(404, "not_found");
  const { data, error } = await adminClient().storage.from("identities").download(key);
  if (error) throw new ApiError(502, "storage_error");
  const image = decrypt(serverEnv().keyRing, fileContext(key), Buffer.from(await data.arrayBuffer()));
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": "inline",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
