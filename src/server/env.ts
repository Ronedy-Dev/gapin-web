import "server-only";
import { z } from "zod";
import type { KeyRing } from "./crypto";

const key32 = z
  .string()
  .transform((v) => Buffer.from(v, "base64"))
  .refine((b) => b.length === 32, "clé de 32 octets en base64 attendue");

const schema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  GAPIN_ENCRYPTION_KEY_V1: key32,
  // Rotation : ajouter la clé V2, puis passer GAPIN_ENCRYPTION_KEY_CURRENT à 2. La V1 reste pour lire l'ancien.
  GAPIN_ENCRYPTION_KEY_V2: key32.optional(),
  GAPIN_ENCRYPTION_KEY_CURRENT: z.coerce.number().int().min(1).max(2).default(1),
  GAPIN_HMAC_KEY: key32,
});

/** Lu à la demande : le build ne doit pas exiger les secrets. */
export function serverEnv() {
  const env = schema.parse(blankToUndefined(process.env));
  const keys: KeyRing["keys"] = { 1: env.GAPIN_ENCRYPTION_KEY_V1 };
  if (env.GAPIN_ENCRYPTION_KEY_V2) keys[2] = env.GAPIN_ENCRYPTION_KEY_V2;
  return {
    supabaseSecretKey: env.SUPABASE_SECRET_KEY,
    hmacKey: env.GAPIN_HMAC_KEY,
    keyRing: { current: env.GAPIN_ENCRYPTION_KEY_CURRENT, keys } satisfies KeyRing,
  };
}

/** Base Supabase sur cette machine : seul cas où l'envoi des codes peut être simulé. */
export function isLocalSupabase() {
  return /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
}

/** Dans un fichier .env, une ligne « CLE= » signifie « non renseigné ». */
export function blankToUndefined(env: NodeJS.ProcessEnv) {
  return Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ""));
}
