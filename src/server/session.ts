import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  name: z.string().nullable(),
  country: z.string().nullable(),
  has_profile: z.boolean(),
  login: z.string().nullable(),
  shop: z.object({ name: z.string(), slug: z.string(), status: z.string() }).nullable(),
  favorites: z.array(z.string()),
  follows: z.array(z.string()),
});
export type Session = z.infer<typeof schema>;

/** Compte connecté, en un seul appel vérifié par la base. `null` pour un visiteur (aucun appel). */
export const getSession = cache(async (): Promise<Session | null> => {
  if (!(await cookies()).getAll().some((c) => c.name.startsWith("sb-"))) return null;
  const { data, error } = await (await createClient()).rpc("my_session");
  if (error || !data) return null;
  return schema.parse(data);
});
