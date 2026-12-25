import { requireUser } from "@/server/auth";
import { openText, whatsappContext } from "@/server/fields";
import { fromDb, handle } from "@/server/http";
import { myLocation } from "@/server/location";

/** Droit d'accès : toutes les données du compte connecté, dans un fichier. */
export const GET = handle(async (request: Request) => {
  const { supabase } = await requireUser(request);
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) throw fromDb(error);
  const all = data as { boutique?: Record<string, unknown> | null };
  // Numéro, adresse et position sont chiffrés en base : seul le serveur peut les rendre lisibles
  if (all.boutique) {
    const mine = await supabase.rpc("my_shop");
    if (mine.error) throw fromDb(mine.error);
    const shop = mine.data[0];
    if (shop) {
      const where = await myLocation(supabase, shop.seller_id);
      Object.assign(all.boutique, {
        whatsapp: openText(whatsappContext(shop.seller_id), shop.whatsapp_enc),
        adresse: where?.address || null,
        position: where?.position || null,
      });
    }
  }
  return new Response(JSON.stringify(all, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="mes-donnees-gapin.json"',
      "Cache-Control": "no-store",
    },
  });
});
