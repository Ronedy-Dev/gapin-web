import "server-only";
import { createClient, type Session } from "@supabase/supabase-js";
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
  space: z.enum(["client", "seller"]).optional(),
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

export function authClient(ip: string | null) {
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
export const hashIp = (ip: string | null) => (ip ? hashOf("ip", ip).toString("hex") : null);

/** Revérifie TOUT à chaque envoi, même pour un renvoi : voie active, pays ouvert, limites. */
async function allowCode(p: Omit<Pending, "sentAt">): Promise<{ error: string } | { ip: string | null }> {
  if (!(await platformStatus()).code_channels.includes(p.channel)) return { error: t.login.unavailable };
  const admin = adminClient();
  if (p.channel !== "email") {
    const { data } = await admin.from("countries").select("code").eq("status", "open");
    const open = (data ?? []).map((c) => c.code);
    if (loginPhone(p.target, p.country, open) !== p.target) return { error: t.login.badPhone };
  }
  const ip = await clientIp();
  const pass = await admin.rpc("begin_code", { p_target: hashTarget(p), p_ip: hashIp(ip)!, p_channel: p.channel });
  return pass.error ? { error: message(pass.error.message) } : { ip };
}

export async function sendCode(p: Omit<Pending, "sentAt">): Promise<{ error: string } | { pending: Pending }> {
  const allowed = await allowCode(p);
  if ("error" in allowed) return allowed;
  const { ip } = allowed;
  const auth = authClient(ip).auth;
  const { error } = await (p.channel === "email"
    ? auth.signInWithOtp({ email: p.target })
    : auth.signInWithOtp({ phone: p.target }));
  return error ? { error: message(error.code) } : { pending: { ...p, sentAt: Date.now() } };
}

async function allowTry(p: Pick<Pending, "channel" | "target">): Promise<string | null> {
  const ip = await clientIp();
  const { data, error } = await adminClient().rpc("begin_verify", { p_target: hashTarget(p), p_ip: hashIp(ip)! });
  if (error) return message(error.code);
  return data ? null : message("too_many_attempts");
}
const verified = (p: Pick<Pending, "channel" | "target">) =>
  adminClient().rpc("verify_ok", { p_target: hashTarget(p) });

/*
 * Ajout d'un numéro à un compte déjà connecté (ouvert par e-mail). Mêmes contrôles et mêmes limites que la
 * connexion ; la demande part avec la session de l'utilisateur, et le numéro n'est lié qu'après le code.
 */
export async function sendPhoneCode(p: Omit<Pending, "sentAt">): Promise<{ error: string } | { pending: Pending }> {
  const allowed = await allowCode(p);
  if ("error" in allowed) return allowed;
  const { error } = await (await cookieClient()).auth.updateUser({ phone: p.target });
  return error ? { error: message(error.code) } : { pending: { ...p, sentAt: Date.now() } };
}

export async function verifyPhoneCode(p: Pending, token: string): Promise<{ error: string } | { ok: true }> {
  const refusal = await allowTry(p);
  if (refusal) return { error: refusal };
  const { error } = await (await cookieClient()).auth.verifyOtp({ phone: p.target, token, type: "phone_change" });
  if (error) return { error: message(error.code) };
  await verified(p);
  return { ok: true };
}

/** Vérifie le code et rend la session obtenue, sans la déposer nulle part. */
export async function verifyCode(p: Pending, token: string): Promise<{ error: string } | { session: Session }> {
  const tooMany = await allowTry(p);
  if (tooMany) return { error: tooMany };
  const ip = await clientIp();
  const auth = authClient(ip).auth;
  const { data, error } = await (p.channel === "email"
    ? auth.verifyOtp({ email: p.target, token, type: "email" })
    : auth.verifyOtp({ phone: p.target, token, type: "sms" }));
  if (error || !data.session) {
    const refusal = ["account_blocked", "code_expired"].find((c) => error?.message.includes(c));
    return { error: message(refusal === "code_expired" ? "otp_expired" : (refusal ?? error?.code)) };
  }
  await verified(p);
  return { session: data.session };
}

/** Connexion : dépose la session dans des cookies illisibles par JavaScript. */
export async function openSession(session: Session): Promise<{ error: string } | { ok: true }> {
  const set = await (await cookieClient()).auth.setSession(session);
  return set.error ? { error: message(set.error.code) } : { ok: true };
}
