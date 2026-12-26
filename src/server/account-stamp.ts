import "server-only";
import { SELLER_KINDS } from "@/lib/space";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

/**
 * Ce que les autres peuvent changer pendant qu'un espace est ouvert : le statut de la boutique et les
 * notifications non lues de cet espace. La réponse change dès que l'un des deux change.
 */
export async function accountStamp() {
  const session = await getSession();
  if (!session) return null;
  const query = (await createClient())
    .from("notifications")
    .select("id", { count: "exact" })
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(1);
  const { data, count, error } = await (session.space === "seller"
    ? query.in("kind", [...SELLER_KINDS, "message"])
    : query.not("kind", "in", `(${SELLER_KINDS.join(",")})`));
  if (error) return null;
  return `${session.space}:${session.shop?.status ?? ""}:${count ?? 0}:${data[0]?.id ?? ""}`;
}
