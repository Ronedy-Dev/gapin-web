import "server-only";
import { z } from "zod";
import { channelsSetting } from "@/server/channels";
import { createClient } from "./supabase/server";

const status = z.object({ maintenance: z.boolean(), terms_version: z.string(), code_channels: channelsSetting });

/** Réglages publics de la plateforme, lus à chaque demande : un changement s'applique tout de suite. */
export async function platformStatus() {
  const { data, error } = await (await createClient()).rpc("platform_status");
  if (error) throw new Error("platform_unavailable");
  return status.parse(data);
}
