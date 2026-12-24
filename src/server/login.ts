import "server-only";
import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { t } from "@/i18n";
import { platformStatus } from "@/lib/platform";
import { createClient as cookieClient } from "@/lib/supabase/server";
import { decrypt, encrypt } from "./crypto";
import { serverEnv } from "./env";
import { hashOf } from "./fields";
import { loginPhone } from "./phone";
import { adminClient } from "./supabase-admin";

/** Cookie chiffré de la demande de code en cours. */
export const PENDING_COOKIE = "gapin_otp";

/** Demande en cours : où le code a été envoyé. Gardée dans un cookie chiffré, donc impossible à modifier. */
const pendingSchema = z.object({
  channel: z.enum(["whatsapp", "sms", "email"]),
  target: z.string().max(254),
  country: z.string().max(2),
  sentAt: z.number(),
});
export type Pending = z.infer<typeof pendingSchema>;
const TEN_MINUTES = 600_000;

export function sealPending(pending: Pending): string {
  return encrypt(serverEnv().keyRing, "login-pending", Buffer.from(JSON.stringify(pending))).toString("base64url");
}
export function openPending(value: string | undefined): Pending | null {
  if (!value) return null;
  try {
    const text = decrypt(serverEnv().keyRing, "login-pending", Buffer.from(value, "base64url")).toString("utf8");
    const pending = pendingSchema.parse(JSON.parse(text));
    return Date.now() - pending.sentAt < TEN_MINUTES ? pending : null;
  } catch {
    return null;
  }
}

/** À n'activer que derrière un hébergeur qui ÉCRASE cet en-tête (ex. x-real-ip sur Vercel). */
export async function clientIp(): Promise<string | null> {
  const header = process.env.TRUSTED_IP_HEADER;
  return (header && (await headers()).get(header)?.split(",")[0]?.trim()) || null;
}

function authClient(ip: string | null) {
  return createClient(publicEnv().url, serverEnv().supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Sans cette adresse, tous les visiteurs partageraient la même limite chez Supabase
    global: { headers: ip ? { "Sb-Forwarded-For": ip } : {} },
  });
}

function message(code: string | undefined) {
  const known = code && t.login.errors[code];
  if (!known) console.error("auth_error", code);
  return known || t.errors.other;
}

const hashTarget = (p: Pick<Pending, "channel" | "target">) =>
  hashOf(p.channel === "email" ? "email" : "phone", p.target).toString("hex");
const hashIp = (ip: string | null) => (ip ? hashOf("ip", ip).toString("hex") : null);

/** Revérifie TOUT à chaque envoi, même pour un renvoi : voie active, pays ouvert, limites. */
export async function sendCode(p: Omit<Pending, "sentAt">): Promise<{ error: string } | { pending: Pending }> {
  if (!(await platformStatus()).code_channels.includes(p.channel)) return { error: t.login.unavailable };
  const admin = adminClient();
  if (p.channel !== "email") {
    const { data } = await admin.from("countries").select("code").eq("status", "open");
    const open = (data ?? []).map((c) => c.code);
    if (loginPhone(p.target, p.country, open) !== p.target) return { error: t.login.badPhone };
  }
  const ip = await clientIp();
  const pass = await admin.rpc("begin_code", { p_target: hashTarget(p), p_ip: hashIp(ip)!, p_channel: p.channel });
  if (pass.error) return { error: message(pass.error.message) };
  const auth = authClient(ip).auth;
  const { error } = await (p.channel === "email"
    ? auth.signInWithOtp({ email: p.target })
    : auth.signInWithOtp({ phone: p.target }));
  return error ? { error: message(error.code) } : { pending: { ...p, sentAt: Date.now() } };
}

/** Vérifie le code puis dépose la session dans des cookies illisibles par JavaScript. */
export async function verifyCode(p: Pending, token: string): Promise<{ error: string } | { userId: string }> {
  const ip = await clientIp();
  const admin = adminClient();
  const allowed = await admin.rpc("begin_verify", { p_target: hashTarget(p), p_ip: hashIp(ip)! });
  if (allowed.error) return { error: message(allowed.error.code) };
  if (!allowed.data) return { error: message("too_many_attempts") };
  const auth = authClient(ip).auth;
  const { data, error } = await (p.channel === "email"
    ? auth.verifyOtp({ email: p.target, token, type: "email" })
    : auth.verifyOtp({ phone: p.target, token, type: "sms" }));
  if (error || !data.session) {
    const refusal = ["account_blocked", "code_expired"].find((c) => error?.message.includes(c));
    return { error: message(refusal === "code_expired" ? "otp_expired" : (refusal ?? error?.code)) };
  }
  await admin.rpc("verify_ok", { p_target: hashTarget(p) });
  const set = await (await cookieClient()).auth.setSession(data.session);
  return set.error ? { error: message(set.error.code) } : { userId: data.session.user.id };
}
