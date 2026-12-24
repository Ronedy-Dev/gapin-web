import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "./env";

/** Droits complets sur la base : à n'utiliser qu'après avoir vérifié l'utilisateur. */
export function adminClient() {
  return createClient<Database>(publicEnv().url, serverEnv().supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
