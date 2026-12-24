import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { createClient as cookieClient } from "@/lib/supabase/server";
import { isSameOrigin } from "./csrf";
import { ApiError } from "./http";

/**
 * Identifie l'appelant : jeton « Bearer » (applis mobiles) ou cookie de session (web, avec contrôle CSRF).
 * Le client renvoyé agit AU NOM de l'utilisateur : la base applique ses règles.
 */
export async function requireUser(request: Request) {
  const header = request.headers.get("authorization");
  let supabase;
  let token: string | undefined;
  if (header) {
    token = /^Bearer (\S+)$/.exec(header)?.[1];
    if (!token) throw new ApiError(401, "unauthorized");
    const { url, publishableKey } = publicEnv();
    supabase = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  } else {
    if (!isSameOrigin(request)) throw new ApiError(403, "cross_origin");
    supabase = await cookieClient();
  }
  // getUser interroge le serveur d'authentification : une session révoquée est refusée
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "unauthorized");
  return { supabase, userId: data.user.id };
}
