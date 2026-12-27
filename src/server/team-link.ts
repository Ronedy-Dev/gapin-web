import "server-only";
import { decrypt, encrypt } from "./crypto";
import { serverEnv } from "./env";

/*
 * Lien d'invitation ou de réinitialisation de l'équipe. La partie secrète est scellée par le serveur :
 * seul un lien fabriqué par le back-office est accepté.
 */
export type LinkType = "invite" | "recovery";
const context = (type: LinkType) => `team-link:${type}`;

export const sealLink = (type: LinkType, hash: string) =>
  `${type}.${encrypt(serverEnv().keyRing, context(type), Buffer.from(hash, "utf8")).toString("base64url")}`;

export function openLink(link: string): { type: LinkType; hash: string } | null {
  const parts = /^(invite|recovery)\.([A-Za-z0-9_-]{20,200})$/.exec(link);
  if (!parts) return null;
  const type = parts[1] as LinkType;
  try {
    const sealed = Buffer.from(parts[2]!, "base64url");
    return { type, hash: decrypt(serverEnv().keyRing, context(type), sealed).toString("utf8") };
  } catch {
    return null;
  }
}
