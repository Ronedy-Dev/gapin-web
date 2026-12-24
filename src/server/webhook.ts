import { createHmac, timingSafeEqual } from "node:crypto";

const TOLERANCE_SECONDS = 300;

/** Signature « Standard Webhooks » des hooks Supabase : HMAC-SHA256 de `id.horodatage.corps`. */
export function isSignedHook(headers: Headers, body: string, secret: string | undefined, now = Date.now()): boolean {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!secret || !id || !timestamp || !signatures) return false;
  if (!/^\d+$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) return false;
  const content = `${id}.${timestamp}.${body}`;
  // Pendant une rotation, Supabase peut signer avec deux secrets séparés par « | »
  return secret.split("|").some((s) => {
    const key = Buffer.from(s.replace(/^v1,whsec_/, ""), "base64");
    if (key.length < 24) return false;
    const expected = createHmac("sha256", key).update(content).digest();
    return signatures.split(" ").some((signature) => {
      const [version, value = ""] = signature.split(",");
      const given = Buffer.from(value, "base64");
      return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
    });
  });
}
