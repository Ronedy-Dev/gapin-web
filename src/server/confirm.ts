import "server-only";
import type { User } from "@supabase/supabase-js";
import { t } from "@/i18n";
import { platformStatus } from "@/lib/platform";
import { countries } from "./catalog";
import { sendCode, verifyCode } from "./login";
import { adminClient } from "./supabase-admin";

/*
 * Actions sensibles : un nouveau code, même quand la session est ouverte. Il part à l'adresse ou au numéro
 * de connexion DU COMPTE, jamais à une valeur venue du formulaire. La session créée pour vérifier le code
 * ne va dans aucun cookie et est fermée aussitôt l'action faite.
 */
export type Confirmation = { confirm: string } | { error: string };

async function contactOf(user: User) {
  const { code_channels } = await platformStatus();
  if (user.email && code_channels.includes("email")) return { channel: "email" as const, target: user.email };
  const channel = (["whatsapp", "sms"] as const).find((c) => code_channels.includes(c));
  return user.phone && channel ? { channel, target: `+${user.phone}` } : null;
}

/**
 * Sans code : en envoie un. Avec le bon code : exécute `action` avec le jeton tout juste obtenu.
 * Les limites d'envoi et d'essai sont celles de la connexion.
 */
export async function withFreshCode<T>(
  user: User,
  code: string,
  action: (accessToken: string) => Promise<T>,
): Promise<T | Confirmation> {
  const contact = await contactOf(user);
  if (!contact) return { error: t.login.unavailable };
  // Un numéro complet se lit depuis n'importe quel pays ouvert ; son propre pays est revérifié à l'envoi
  const country = (await countries()).find((c) => c.status === "open")?.code ?? "";
  if (!code) {
    const sent = await sendCode({ ...contact, country });
    if ("error" in sent) return sent;
    return { confirm: t.login.sentTo(t.login.sent[contact.channel], contact.target) };
  }
  if (!/^\d{6}$/.test(code)) return { error: t.login.badCode };
  const result = await verifyCode({ ...contact, country, sentAt: Date.now() }, code);
  if ("error" in result) return result;
  try {
    if (result.session.user.id !== user.id) return { error: t.errors.not_allowed };
    return await action(result.session.access_token);
  } finally {
    await adminClient().auth.admin.signOut(result.session.access_token, "local");
  }
}
