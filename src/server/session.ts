import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { Space } from "@/lib/space";
import { readSpace } from "./space";

const schema = z.object({
  name: z.string().nullable(),
  country: z.string().nullable(),
  has_profile: z.boolean(),
  login: z.string().nullable(),
  shop: z.object({ name: z.string(), slug: z.string(), status: z.string() }).nullable(),
  favorites: z.array(z.string()),
  follows: z.array(z.string()),
  /** Notifications non lues de chaque espace (zéro tant que la base n'est pas mise à jour). */
  unread: z.object({ client: z.number(), seller: z.number() }).default({ client: 0, seller: 0 }),
  to_accept: z.array(z.enum(["terms", "seller_rules"])).default([]),
});
/** `space` : l’espace ouvert. Sans boutique, toujours client ; avec, vendeur tant que rien d’autre n’est choisi. */
export type Session = z.infer<typeof schema> & { space: Space };

/** Compte connecté, en un seul appel vérifié par la base. `null` pour un visiteur (aucun appel). */
export const getSession = cache(async (): Promise<Session | null> => {
  if (!(await cookies()).getAll().some((c) => c.name.startsWith("sb-"))) return null;
  const { data, error } = await (await createClient()).rpc("my_session");
  if (error || !data) return null;
  const session = schema.parse(data);
  return { ...session, space: session.shop ? ((await readSpace()) ?? "seller") : "client" };
});
