import { createHash, timingSafeEqual } from "node:crypto";

/** Comparaison à temps constant de « Authorization: Bearer <secret> ». Refuse si le secret est absent ou court. */
export function isCronRequest(header: string | null, secret: string | undefined): boolean {
  if (!header || !secret || secret.length < 32) return false;
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(header), hash(`Bearer ${secret}`));
}
