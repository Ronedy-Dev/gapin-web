import { isCronRequest } from "@/server/cron";
import { ApiError, fromDb, handle, json } from "@/server/http";
import { purgePhotos } from "@/server/photo-purge";
import { adminClient } from "@/server/supabase-admin";

type Due = { id: string; front_key: string; back_key: string | null; selfie_key: string };

// Appelée une fois par jour (vercel.json) : pièces échues, ménage, invitations à noter, puis photos sans usage
export const GET = handle(async (request: Request) => {
  if (!isCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    throw new ApiError(401, "unauthorized");
  }
  const admin = adminClient();
  const { data, error } = await admin.rpc("identities_to_purge");
  if (error) throw fromDb(error);
  let purged = 0;
  for (const row of data as Due[]) {
    const keys = [row.front_key, row.back_key, row.selfie_key].filter((k): k is string => !!k);
    // Les fichiers d'abord : si la suppression échoue, la ligne reste et sera retentée
    const removed = await admin.storage.from("identities").remove(keys);
    if (removed.error) continue;
    const done = await admin.rpc("identity_purged", { p_id: row.id });
    if (done.error) throw fromDb(done.error);
    purged++;
  }
  const done = await admin.rpc("housekeeping"); // pièces expirées, mises à la une finies, journaux de plus de 12 mois
  if (done.error) throw fromDb(done.error);
  const erased = await admin.rpc("erase_closed_accounts"); // comptes fermés depuis plus de 30 jours
  if (erased.error) throw fromDb(erased.error);
  // Sans bloquer le ménage : une invitation manquée repart au passage suivant
  const invited = await admin.rpc("invite_reviews");
  if (invited.error) console.error("invite_reviews_error", invited.error.code);
  const photos = await purgePhotos(); // en dernier : après les comptes effacés
  return json({
    ...photos,
    review_invites: invited.data ?? 0,
    purged,
    accounts_erased: erased.data,
    remaining: (data as Due[]).length - purged,
    ...(done.data as object),
  });
});
