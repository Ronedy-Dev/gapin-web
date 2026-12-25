"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { signInTo, type Space } from "@/lib/space";
import { createClient } from "@/lib/supabase/server";
import { countries } from "@/server/catalog";
import { CHANNELS } from "@/server/channels";
import {
  clientIp,
  openPending,
  openSession,
  PENDING_COOKIE,
  sealPending,
  sendCode,
  verifyCode,
  type Pending,
} from "@/server/login";
import { loginPhone } from "@/server/phone";
import { getSession } from "@/server/session";
import { markSpace } from "@/server/space";
import { isHuman } from "@/server/turnstile";
import type { LoginState } from "@/components/login-state";

/** Déjà connecté : changer d'espace ne redemande pas de code. Sans session, on repasse par la connexion. */
export async function switchSpace(to: Space) {
  const space = z.enum(["client", "seller"]).parse(to);
  const session = await getSession();
  if (!session?.has_profile) redirect(signInTo(space));
  if (space === "seller" && !session.shop) redirect("/vendre");
  await markSpace(space);
  redirect(space === "seller" ? "/ma-boutique" : "/mon-espace");
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

async function remember(pending: Pending): Promise<LoginState> {
  (await cookies()).set(PENDING_COOKIE, sealPending(pending), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return { step: "code", channel: pending.channel, target: pending.target };
}

/** Connexion en une seule action : code, vérification, puis prénom pour un nouveau compte. */
export async function login(prev: LoginState, form: FormData): Promise<LoginState> {
  const intent = field(form, "intent");
  if (intent === "send") return send(form);
  if (intent === "profile") return createProfile(form);
  const pending = openPending((await cookies()).get(PENDING_COOKIE)?.value);
  if (!pending) return { step: "contact", error: t.login.expired };
  const here = { step: "code", channel: pending.channel, target: pending.target } as const;
  if (intent === "change") {
    (await cookies()).delete(PENDING_COOKIE);
    return { step: "contact", channel: pending.channel, space: pending.space };
  }
  if (intent === "resend" || intent === "sms") {
    // Seul changement permis ici : passer de WhatsApp au SMS, vers le même numéro
    const channel = intent === "sms" && pending.channel === "whatsapp" ? "sms" : pending.channel;
    const sent = await sendCode({ channel, target: pending.target, country: pending.country, space: pending.space });
    if ("error" in sent) return { ...here, error: sent.error };
    return { ...(await remember(sent.pending)), info: t.login.resent };
  }
  const code = field(form, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ...here, error: t.login.badCode };
  const result = await verifyCode(pending, code);
  if ("error" in result) return { ...here, error: result.error };
  const opened = await openSession(result.session);
  if ("error" in opened) return { ...here, error: opened.error };
  (await cookies()).delete(PENDING_COOKIE);
  await (await createClient()).rpc("reopen_my_account"); // revenir dans les 30 jours annule la suppression
  // Sans espace imposé, le compte décide : avec boutique, vendeur ; sans boutique, la session reste « client »
  await markSpace(pending.space ?? "seller");
  return finish();
}

async function finish(): Promise<LoginState> {
  const session = await getSession();
  refresh();
  if (!session?.has_profile) return { step: "profile" };
  return { step: "done", name: session.name ?? "", shop: session.shop ?? undefined, space: session.space ?? "client" };
}

async function send(form: FormData): Promise<LoginState> {
  const channel = z.enum(CHANNELS).safeParse(form.get("channel")).data ?? "email";
  const value = field(form, "contact").slice(0, 254);
  const space = z.enum(["client", "seller"]).optional().catch(undefined).parse(field(form, "space"));
  const back = { step: "contact", channel, value, space } as const;
  if (!(await isHuman(field(form, "cf-turnstile-response"), await clientIp())))
    return { ...back, error: t.login.robot };
  let target: string | null | undefined;
  let country = "";
  if (channel === "email") target = z.email().safeParse(value.toLowerCase()).data;
  else {
    const chosen = (await currentCountry()).country.code;
    const open = (await countries()).filter((c) => c.status === "open").map((c) => c.code);
    // Un numéro tapé sans indicatif est lu dans le pays choisi, s'il est ouvert
    country = open.includes(chosen) ? chosen : (open[0] ?? "");
    target = loginPhone(value, country, open);
  }
  if (!target) return { ...back, error: channel === "email" ? t.login.badEmail : t.login.badPhone };
  const sent = await sendCode({ channel, target, country, space });
  return "error" in sent ? { ...back, error: sent.error } : remember(sent.pending);
}

const profile = z.object({ name: z.string().min(2).max(60), terms: z.literal("on"), version: z.string().max(30) });

async function createProfile(form: FormData): Promise<LoginState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { step: "contact", error: t.login.expired };
  const name = field(form, "firstName");
  const input = profile.safeParse({ name, terms: form.get("terms"), version: form.get("termsVersion") });
  const back = { step: "profile", value: name } as const;
  if (!input.success) return { ...back, error: t.login.badProfile };
  const { error } = await supabase.from("profiles").insert({
    id: data.user.id,
    first_name: input.data.name,
    country_code: (await currentCountry()).country.code,
    terms_version: input.data.version, // version affichée ; la base refuse une version périmée et date l'accord
  });
  if (error?.message === "terms_required") return { ...back, error: t.login.termsChanged };
  if (error && error.code !== "23505") {
    console.error("profile_error", error.code);
    return { ...back, error: t.login.saveError };
  }
  return finish();
}
