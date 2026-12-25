import "server-only";
import { fromDb } from "./http";
import { adminClient } from "./supabase-admin";

export type ConsentKind = "terms" | "seller_rules" | "identity";

/**
 * Accord daté. `userId` vient de la session vérifiée ; `version` est celle affichée à l'écran :
 * la base refuse une version périmée.
 */
export async function recordConsent(userId: string, kind: ConsentKind, version: string) {
  const { error } = await adminClient().rpc("record_consent", { p_user: userId, p_kind: kind, p_version: version });
  if (error) throw fromDb(error);
}
