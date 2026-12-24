import "server-only";
import { cookies } from "next/headers";
import type { LoginState } from "@/components/login-state";
import { openPending } from "./login";

/** Demande d'ajout de numéro en cours : cookie chiffré, distinct de celui de la connexion. */
export const PHONE_COOKIE = "gapin_tel";

/** Page rechargée ou retour depuis WhatsApp : le code reste demandé. */
export async function phoneStep(): Promise<LoginState> {
  const pending = openPending((await cookies()).get(PHONE_COOKIE)?.value);
  return pending ? { step: "code", channel: pending.channel, target: pending.target } : { step: "contact" };
}
