import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { hashOf } from "./fields";
import { clientIp, hashIp } from "./login";
import { staffContextSchema } from "./staff";
import { adminClient } from "./supabase-admin";

/* Contrôles communs à la connexion de l'équipe et au mot de passe oublié. */

/** Même compteur que les codes de connexion : 8 essais par quart d'heure et par compte, 40 par adresse IP. */
export const attempts = (key: string) => hashOf("email", `equipe:${key}`).toString("hex");
export async function allowTry(key: string): Promise<boolean> {
  const ip = await clientIp();
  const { data, error } = await adminClient().rpc("begin_verify", { p_target: attempts(key), p_ip: hashIp(ip)! });
  return !error && data === true;
}

/** État du membre pour un jeton donné, avant de garder la moindre session. */
export async function stateOf(token: string) {
  const { url, publishableKey } = publicEnv();
  const asMember = createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  return staffContextSchema.safeParse((await asMember.rpc("staff_context")).data).data?.state;
}
