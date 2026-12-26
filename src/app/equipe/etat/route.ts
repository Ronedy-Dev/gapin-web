import { z } from "zod";
import { handle, json } from "@/server/http";
import { staffContextSchema, teamClient } from "@/server/staff";

/**
 * Interrogée par les files du back-office ouvertes (sous /equipe : la session de l'équipe n'est envoyée que
 * là). La base applique les droits et les pays du membre. Aucune donnée n'est rendue : un repère seulement.
 */
export const GET = handle(async (request: Request) => {
  const supabase = await teamClient();
  const context = staffContextSchema.safeParse((await supabase.rpc("staff_context")).data);
  if (!context.success || context.data.state !== "ok") return json({ error: "not_allowed" }, 403);

  const asked = new URL(request.url).searchParams.get("boutique");
  if (asked !== null) {
    const { data } = await supabase
      .from("sellers")
      .select("status, updated_at, deleted_at")
      .eq("id", z.guid().parse(asked))
      .maybeSingle();
    return json({ stamp: data ? `${data.status}:${data.updated_at}:${data.deleted_at ?? ""}` : "" });
  }
  const countries = context.data.countries.map((c) => c.code);
  const [shops, reports] = await Promise.all([
    supabase
      .from("sellers")
      .select("updated_at", { count: "exact" })
      .eq("status", "pending")
      .is("deleted_at", null)
      .in("country_code", countries)
      .order("updated_at", { ascending: false })
      .limit(1),
    supabase
      .from("reports")
      .select("created_at", { count: "exact" })
      .neq("status", "closed")
      .in("country_code", countries)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  return json({
    stamp: [shops.count, shops.data?.[0]?.updated_at, reports.count, reports.data?.[0]?.created_at].join(":"),
  });
});
