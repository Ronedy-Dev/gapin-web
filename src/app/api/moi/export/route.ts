import { requireUser } from "@/server/auth";
import { fromDb, handle } from "@/server/http";

/** Droit d'accès : toutes les données du compte connecté, dans un fichier. */
export const GET = handle(async (request: Request) => {
  const { supabase } = await requireUser(request);
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) throw fromDb(error);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="mes-donnees-gapin.json"',
      "Cache-Control": "no-store",
    },
  });
});
