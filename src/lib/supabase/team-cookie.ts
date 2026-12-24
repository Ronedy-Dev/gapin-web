import { sessionCookie, type SessionCookie } from "./cookies";

const TWELVE_HOURS = 60 * 60 * 12;

/**
 * Session de l'équipe, séparée de celle du site : envoyée seulement sous /equipe, jamais depuis un autre site,
 * et gardée 12 heures au plus (la base refuse de toute façon une session plus ancienne).
 */
export const teamSessionCookie: SessionCookie = {
  options: { ...sessionCookie, sameSite: "strict", name: "gapin-equipe", path: "/equipe" },
  cap: (options) => (options.maxAge ? { ...options, maxAge: Math.min(options.maxAge, TWELVE_HOURS) } : options),
};

/** Seuls les scripts portant le jeton de la page s'exécutent. */
export function teamCsp(nonce: string): string {
  const dev = process.env.NODE_ENV === "development";
  const turnstile = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? " https://challenges.cloudflare.com" : "";
  const photos = process.env.NEXT_PUBLIC_IMAGES_URL ? ` ${new URL(process.env.NEXT_PUBLIC_IMAGES_URL).origin}` : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    `img-src 'self' data:${photos}`,
    `frame-src ${turnstile || "'none'"}`,
    `connect-src 'self'${turnstile}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'self'",
  ].join("; ");
}
