"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { equipe as t } from "@/i18n/equipe";
import { publicEnv } from "@/lib/env";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { hashOf } from "@/server/fields";
import { authClient, clientIp, hashIp } from "@/server/login";
import { requireStaff, staffContextSchema, teamClient } from "@/server/staff";
import { adminClient } from "@/server/supabase-admin";
import { isHuman } from "@/server/turnstile";
import type { TeamLogin } from "@/components/equipe/login-form";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** Fonction absente : la migration n'a pas encore été appliquée. */
const NOT_MIGRATED = "PGRST202";

/** Même compteur que les codes de connexion : 8 essais par quart d'heure et par compte, 40 par adresse IP. */
const attempts = (key: string) => hashOf("email", `equipe:${key}`).toString("hex");
async function allowTry(key: string): Promise<boolean> {
  const ip = await clientIp();
  const { data, error } = await adminClient().rpc("begin_verify", { p_target: attempts(key), p_ip: hashIp(ip)! });
  return !error && data === true;
}

export async function teamLogin(prev: TeamLogin, form: FormData): Promise<TeamLogin> {
  const intent = field(form, "intent");
  if (intent === "restart") {
    await (await teamClient()).auth.signOut({ scope: "local" });
    return { step: "password" };
  }
  return intent === "verify" ? verify(prev, form) : password(form);
}

/** État du membre pour un jeton donné, avant de garder la moindre session. */
async function stateOf(token: string) {
  const { url, publishableKey } = publicEnv();
  const asMember = createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  return staffContextSchema.safeParse((await asMember.rpc("staff_context")).data).data?.state;
}

async function password(form: FormData): Promise<TeamLogin> {
  const email = field(form, "email").toLowerCase().slice(0, 254);
  const secret = String(form.get("password") ?? "").slice(0, 200);
  const back = (error: string): TeamLogin => ({ step: "password", email, error });
  if (!(await isHuman(field(form, "cf-turnstile-response"), await clientIp()))) return back(t.login.robot);
  if (!z.email().safeParse(email).success || !secret) return back(t.login.refused);
  if (!(await allowTry(email))) return back(t.login.tooMany);

  // La demande part de notre serveur, après nos contrôles. Une seule réponse pour tous les refus.
  const { data, error } = await authClient(await clientIp()).auth.signInWithPassword({ email, password: secret });
  if (error || !data.session) return back(t.login.refused);
  if (!["mfa_required", "ok"].includes((await stateOf(data.session.access_token)) ?? "")) {
    await adminClient().auth.admin.signOut(data.session.access_token, "local");
    return back(t.login.refused);
  }
  await adminClient().rpc("verify_ok", { p_target: attempts(email) });

  const supabase = await teamClient();
  const stored = await supabase.auth.setSession(data.session);
  if (stored.error) return back(t.login.failed);
  const factors = await supabase.auth.mfa.listFactors();
  if (factors.error) return back(t.login.failed);
  const verified = factors.data.totp[0];
  if (verified) return { step: "code", factorId: verified.id };

  // Première connexion : les essais d'activation abandonnés sont effacés, puis un nouveau secret est créé
  for (const factor of factors.data.all) await supabase.auth.mfa.unenroll({ factorId: factor.id });
  const enrolled = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "Gapin" });
  if (enrolled.error) return back(t.login.failed);
  const { id, totp } = enrolled.data;
  return { step: "enroll", factorId: id, qr: totp.qr_code, secret: totp.secret };
}

async function verify(prev: TeamLogin, form: FormData): Promise<TeamLogin> {
  const factorId = z.guid().safeParse(form.get("factorId"));
  const supabase = await teamClient();
  const { data } = await supabase.auth.getUser();
  if (!factorId.success || !data.user) return { step: "password", error: t.login.expired };
  const here: TeamLogin =
    prev.step === "enroll" ? { ...prev, error: undefined } : { step: "code", factorId: factorId.data };
  const code = field(form, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ...here, error: t.login.badCode };
  if (!(await allowTry(`totp:${data.user.id}`))) return { ...here, error: t.login.tooMany };
  // Plusieurs appareils : chacun a son secret, le code est essayé sur chacun
  const factors = prev.step === "enroll" ? [] : ((await supabase.auth.mfa.listFactors()).data?.totp ?? []);
  let accepted = false;
  for (const id of factors.length ? factors.map((f) => f.id) : [factorId.data]) {
    accepted = !(await supabase.auth.mfa.challengeAndVerify({ factorId: id, code })).error;
    if (accepted) break;
  }
  if (!accepted) return { ...here, error: t.login.badCode };
  await adminClient().rpc("verify_ok", { p_target: attempts(`totp:${data.user.id}`) });
  redirect("/equipe");
}

export async function teamLogout() {
  await (await teamClient()).auth.signOut({ scope: "local" });
  redirect("/equipe/connexion");
}

export type Decided = { error?: string };
const decision = z.object({
  seller: z.guid(),
  decision: z.enum(["approved", "rejected", "resubmit"]),
  seen: z.string().max(40),
  reason: z.string().max(500),
});

export async function decide(_prev: Decided, form: FormData): Promise<Decided> {
  const { supabase } = await requireStaff();
  const input = decision.safeParse({
    seller: field(form, "seller"),
    decision: field(form, "decision"),
    seen: field(form, "seen"),
    reason: field(form, "reason"),
  });
  if (!input.success) return { error: t.decision.failed };
  const { seller, seen, reason } = input.data;
  if (input.data.decision === "approved" && form.get("compared") !== "on") return { error: t.decision.needCheck };

  // Le vendeur a pu envoyer une autre pièce pendant l'examen : la base ne valide jamais ce qui n'a pas été vu
  const choice = { p_seller: seller, p_decision: input.data.decision, p_reason: reason };
  let { error } = await supabase.rpc("decide_seller_seen", { ...choice, p_seen: seen });
  if (error?.code === NOT_MIGRATED) {
    // Base pas encore mise à jour : le même contrôle, fait par le site
    const current = await supabase.from("sellers").select("updated_at").eq("id", seller).maybeSingle();
    if (current.data?.updated_at !== seen) return { error: t.decision.changed };
    ({ error } = await supabase.rpc("decide_seller", choice));
  }
  if (error?.message === "changed") return { error: t.decision.changed };
  if (error) return { error: t.decision.errors[error.message] ?? t.decision.failed };
  redirect("/equipe");
}

export type Accepted = { error?: string };

/** Lien d'invitation ou de réinitialisation : le membre choisit son mot de passe, puis se connecte normalement. */
export async function acceptLink(_prev: Accepted, form: FormData): Promise<Accepted> {
  const link = /^(invite|recovery)\.([A-Za-z0-9_-]{20,200})$/.exec(field(form, "link"));
  if (!link) return { error: t.invitation.invalid };
  const password = String(form.get("password") ?? "");
  // Vérifié AVANT d'utiliser le lien, qui ne sert qu'une fois
  if (password.length < 12 || password.length > 72) return { error: t.invitation.short };
  if (password !== form.get("confirm")) return { error: t.invitation.mismatch };
  const [, type, token_hash] = link;
  const { data, error } = await authClient(await clientIp()).auth.verifyOtp({
    type: type as "invite" | "recovery",
    token_hash: token_hash!,
  });
  if (error || !data.session) return { error: t.invitation.invalid };
  const state = await stateOf(data.session.access_token);
  const done =
    state === "password_required" &&
    !(await adminClient().auth.admin.updateUserById(data.session.user.id, { password })).error;
  await adminClient().auth.admin.signOut(data.session.access_token, "local");
  if (!done) return { error: t.invitation.invalid };
  redirect("/equipe/connexion?pret=1");
}
