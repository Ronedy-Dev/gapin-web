import "server-only";
import { isLocalSupabase } from "./env";

/**
 * Contrôle anti-robot, fait par NOTRE serveur : l'envoi des codes utilise la clé secrète de Supabase,
 * qui ignore son propre CAPTCHA. Obligatoire en ligne, facultatif en local.
 */
export async function isHuman(token: string, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (!isLocalSupabase()) console.error("turnstile_not_configured");
    return isLocalSupabase();
  }
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    return ((await res.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}
