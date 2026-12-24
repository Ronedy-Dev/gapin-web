import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import type { Space } from "@/lib/space";
import { createClient } from "@/lib/supabase/server";
import { decrypt, encrypt } from "./crypto";
import { serverEnv } from "./env";

/*
 * L'espace choisi à la connexion, scellé et lié à CETTE session : illisible, impossible à fabriquer,
 * et sans valeur après une nouvelle connexion.
 */
const SPACE_COOKIE = "gapin_espace";
const schema = z.object({ session: z.string(), space: z.enum(["client", "seller"]) });

export async function markSpace(space: Space) {
  const { data } = await (await createClient()).auth.getClaims();
  const session = data?.claims.session_id;
  if (!session) return;
  const sealed = encrypt(serverEnv().keyRing, "space", Buffer.from(JSON.stringify({ session, space })));
  (await cookies()).set(SPACE_COOKIE, sealed.toString("base64url"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
}

export async function readSpace(): Promise<Space | null> {
  const value = (await cookies()).get(SPACE_COOKIE)?.value;
  if (!value) return null;
  try {
    const text = decrypt(serverEnv().keyRing, "space", Buffer.from(value, "base64url")).toString("utf8");
    const mark = schema.parse(JSON.parse(text));
    const { data } = await (await createClient()).auth.getClaims();
    return data?.claims.session_id === mark.session ? mark.space : null;
  } catch {
    return null;
  }
}
