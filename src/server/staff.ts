import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { teamSessionCookie } from "@/lib/supabase/team-cookie";

/** Client agissant au nom du membre de l'équipe : la base applique ses droits et ses pays. */
export async function teamClient() {
  await connection();
  const store = await cookies();
  const { url, publishableKey } = publicEnv();
  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: teamSessionCookie.options,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, teamSessionCookie.cap(options)));
        } catch {
          // Appelé depuis un Server Component : le proxy rafraîchit la session.
        }
      },
    },
  });
}

export const staffContextSchema = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("ok"),
    name: z.string(),
    role: z.string(),
    is_super: z.boolean(),
    permissions: z.array(z.string()),
    countries: z.array(z.object({ code: z.string(), name: z.string() })),
  }),
  z.object({
    state: z.enum(["not_staff", "blocked", "invite_expired", "password_required", "mfa_required", "expired"]),
  }),
]);
export type Staff = Extract<z.infer<typeof staffContextSchema>, { state: "ok" }>;

/**
 * À appeler par CHAQUE page et CHAQUE action du back-office : la mise en page ne protège rien.
 * La base vérifie mot de passe, double authentification, session ouverte et âge de la session.
 */
export const requireStaff = cache(async () => {
  const supabase = await teamClient();
  const { data } = await supabase.rpc("staff_context");
  const context = staffContextSchema.safeParse(data);
  if (!context.success || context.data.state !== "ok") redirect("/equipe/connexion");
  return { supabase, staff: context.data };
});
