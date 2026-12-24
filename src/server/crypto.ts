// Chiffrement applicatif de Gapin. CÔTÉ SERVEUR UNIQUEMENT : ces clés ne vont jamais
// dans l'application mobile, le navigateur, la base ni Git.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/** Format : [version de clé : 1 octet][IV : 12][tag : 16][données chiffrées] */
export type KeyRing = { current: number; keys: Record<number, Buffer> };

/** `context` lie la valeur à sa ligne, ex. `seller:<uuid>:whatsapp` : copiée ailleurs, elle ne se déchiffre pas. */
export function encrypt(ring: KeyRing, context: string, plain: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(ring, ring.current), iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(context, "utf8"));
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from([ring.current]), iv, cipher.getAuthTag(), data]);
}

export function decrypt(ring: KeyRing, context: string, blob: Buffer): Buffer {
  if (blob.length < 29) throw new Error("invalid_ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", key(ring, blob[0]), blob.subarray(1, 13), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(blob.subarray(13, 29));
  return Buffer.concat([decipher.update(blob.subarray(29)), decipher.final()]);
}

/** Seuls les lettres et les chiffres comptent : « GA-12/34 » et « ga 1234 » désignent la même pièce. */
export const normalizeId = (value: string) =>
  value
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

export type FingerprintKind = "id_number" | "phone" | "email" | "ip";

/** Empreinte pour l'unicité, la liste noire et les limites (clé distincte de la clé de chiffrement). */
export function fingerprint(hmacKey: Buffer, kind: FingerprintKind, value: string): Buffer {
  if (hmacKey.length < 32) throw new Error("hmac_key_too_short");
  const normalized = kind === "id_number" || kind === "phone" ? normalizeId(value) : value.trim().toLowerCase();
  return createHmac("sha256", hmacKey).update(`${kind}:${normalized}`, "utf8").digest();
}

function key(ring: KeyRing, version: number): Buffer {
  const k = ring.keys[version];
  if (!k || k.length !== 32) throw new Error("unknown_or_invalid_key");
  return k;
}
