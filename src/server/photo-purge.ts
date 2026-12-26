import "server-only";
import { fromDb } from "./http";
import { adminClient } from "./supabase-admin";

/** Efface du stockage les photos que la base déclare sans usage (500 au plus par passage). Irréversible. */
export async function purgePhotos() {
  const admin = adminClient();
  const due = await admin.rpc("photos_to_purge");
  if (due.error) throw fromDb(due.error);
  const { keys, blocked } = due.data as { keys: string[]; blocked: number };
  if (blocked) console.error(`[ménage] ${blocked} photos sans produit : trop pour être normal, rien d'orphelin effacé`);
  if (keys.length) {
    // Les fichiers d'abord : si la suppression échoue, les lignes restent et tout sera retenté demain
    const removed = await admin.storage.from("products").remove(keys);
    if (removed.error) return { photos_purged: 0, photos_blocked: blocked };
    const done = await admin.rpc("photos_purged", { p_keys: keys });
    if (done.error) throw fromDb(done.error);
  }
  return { photos_purged: keys.length, photos_blocked: blocked };
}
