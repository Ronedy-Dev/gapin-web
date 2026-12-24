import "server-only";
import { decrypt, encrypt, fingerprint, type FingerprintKind } from "./crypto";
import { serverEnv } from "./env";

/** Format bytea attendu et renvoyé par l'API : \x suivi d'hexadécimal. */
export const toBytea = (b: Buffer) => `\\x${b.toString("hex")}`;
export const fromBytea = (s: string) => Buffer.from(s.replace(/^\\x/, ""), "hex");

export const sealText = (context: string, value: string) =>
  toBytea(encrypt(serverEnv().keyRing, context, Buffer.from(value, "utf8")));
export const openText = (context: string, bytea: string) =>
  decrypt(serverEnv().keyRing, context, fromBytea(bytea)).toString("utf8");

export const hashOf = (kind: FingerprintKind, value: string) => fingerprint(serverEnv().hmacKey, kind, value);

export const whatsappContext = (sellerId: string) => `seller:${sellerId}:whatsapp`;
export const idNumberContext = (sellerId: string) => `seller:${sellerId}:id_number`;
export const fileContext = (storageKey: string) => `identity-file:${storageKey}`;
export const addressContext = (sellerId: string) => `seller:${sellerId}:address`;
export const locationContext = (sellerId: string) => `seller:${sellerId}:location`;
