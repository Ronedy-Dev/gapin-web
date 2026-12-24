import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Compte d'essai inscrit par l'équipe (réglage `test_accounts`). Faux si la base n'a pas encore la migration. */
export const isTestAccount = cache(async (): Promise<boolean> => {
  const { data } = await (await createClient()).rpc("my_test_account");
  return data === true;
});
