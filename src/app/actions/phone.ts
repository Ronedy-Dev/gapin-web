"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { createClient } from "@/lib/supabase/server";
import { countries } from "@/server/catalog";
import { clientIp, openPending, sealPending, sendPhoneCode, verifyPhoneCode, type Pending } from "@/server/login";
import { loginPhone } from "@/server/phone";
import { PHONE_COOKIE } from "@/server/phone-pending";
import { isHuman } from "@/server/turnstile";
import type { LoginState } from "@/components/login-state";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

async function remember(pending: Pending): Promise<LoginState> {
  (await cookies()).set(PHONE_COOKIE, sealPending(pending), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return { step: "code", channel: pending.channel, target: pending.target };
}

/** Le compte connecté, seulement s'il n'a pas encore de numéro vérifié : cette action n'en REMPLACE jamais un. */
async function accountWithoutPhone() {
  const { data } = await (await createClient()).auth.getUser();
  return !!data.user && !(data.user.phone && data.user.phone_confirmed_at);
}

export async function addPhone(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!(await accountWithoutPhone())) return { step: "contact", error: t.errors.not_allowed };
  const intent = field(form, "intent");
  if (intent === "send") return send(form);
  const pending = openPending((await cookies()).get(PHONE_COOKIE)?.value);
  if (!pending) return { step: "contact", error: t.login.expired };
  const here = { step: "code", channel: pending.channel, target: pending.target } as const;
  if (intent === "change") {
    (await cookies()).delete(PHONE_COOKIE);
    return { step: "contact", channel: pending.channel };
  }
  if (intent === "resend" || intent === "sms") {
    const channel = intent === "sms" && pending.channel === "whatsapp" ? "sms" : pending.channel;
    const sent = await sendPhoneCode({ channel, target: pending.target, country: pending.country });
    if ("error" in sent) return { ...here, error: sent.error };
    return { ...(await remember(sent.pending)), info: t.login.resent };
  }
  const code = field(form, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ...here, error: t.login.badCode };
  const result = await verifyPhoneCode(pending, code);
  if ("error" in result) return { ...here, error: result.error };
  (await cookies()).delete(PHONE_COOKIE);
  refresh();
  return { step: "done" };
}

async function send(form: FormData): Promise<LoginState> {
  const channel = z.enum(["whatsapp", "sms"]).safeParse(form.get("channel")).data ?? "sms";
  const value = field(form, "contact").slice(0, 25);
  const back = { step: "contact", channel, value } as const;
  if (!(await isHuman(field(form, "cf-turnstile-response"), await clientIp())))
    return { ...back, error: t.login.robot };
  const chosen = (await currentCountry()).country.code;
  const open = (await countries()).filter((c) => c.status === "open").map((c) => c.code);
  const country = open.includes(chosen) ? chosen : (open[0] ?? "");
  const target = loginPhone(value, country, open);
  if (!target) return { ...back, error: t.login.badPhone };
  const sent = await sendPhoneCode({ channel, target, country });
  return "error" in sent ? { ...back, error: sent.error } : remember(sent.pending);
}
