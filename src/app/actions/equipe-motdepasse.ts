"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { Reset } from "@/components/equipe/forgot-form";
import { equipe } from "@/i18n/equipe";
import { authClient, clientIp } from "@/server/login";
import { teamClient } from "@/server/staff";
import { adminClient } from "@/server/supabase-admin";
import { allowTry, attempts, stateOf } from "@/server/team-login";
import { isHuman } from "@/server/turnstile";

/*
 * Mot de passe oublié de l'équipe : code reçu par e-mail PUIS code de l'application. Aucun des deux ne suffit
 * seul, et la session obtenue par e-mail n'ouvre pas le back-office (la base exige le mot de passe).
 */
const t = equipe.forgot;
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function resetPassword(prev: Reset, form: FormData): Promise<Reset> {
  const intent = field(form, "intent");
  if (intent === "send") return send(form);
  if (intent === "code") return emailCode(prev, form);
  if (intent === "save") return save(form);
  await (await teamClient()).auth.signOut({ scope: "local" });
  return { step: "email" };
}

async function send(form: FormData): Promise<Reset> {
  const email = field(form, "email").toLowerCase().slice(0, 254);
  const ip = await clientIp();
  const back = (error: string): Reset => ({ step: "email", email, error });
  if (!(await isHuman(field(form, "cf-turnstile-response"), ip))) return back(equipe.login.robot);
  if (!z.email().safeParse(email).success) return back(t.badEmail);
  if (!(await allowTry(`reset-send:${email}`))) return back(equipe.login.tooMany);
  // Envoyé après la réponse, erreurs ignorées : même message et même délai que l'adresse existe ou non
  after(() => authClient(ip).auth.resetPasswordForEmail(email));
  return { step: "code", email };
}

async function emailCode(prev: Reset, form: FormData): Promise<Reset> {
  if (prev.step !== "code") return { step: "email", error: t.expired };
  const here = (error: string): Reset => ({ step: "code", email: prev.email, error });
  const token = field(form, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return here(t.badCode);
  if (!(await allowTry(`reset-code:${prev.email}`))) return here(equipe.login.tooMany);
  const { data, error } = await authClient(await clientIp()).auth.verifyOtp({
    type: "recovery",
    email: prev.email,
    token,
  });
  if (error || !data.session) return here(t.badCode);
  await adminClient().rpc("verify_ok", { p_target: attempts(`reset-code:${prev.email}`) });
  // Membre actif avec un appareil enregistré. Sinon (invitation, accès réinitialisé), l'e-mail seul suffirait.
  const device = data.session.user.factors?.some((f) => f.status === "verified");
  if (!device || (await stateOf(data.session.access_token)) !== "password_required") {
    await adminClient().auth.admin.signOut(data.session.access_token, "local");
    return here(t.notEligible);
  }
  const stored = await (await teamClient()).auth.setSession(data.session);
  return stored.error ? here(equipe.login.failed) : { step: "password" };
}

async function save(form: FormData): Promise<Reset> {
  const back = (error: string): Reset => ({ step: "password", error });
  const password = String(form.get("password") ?? "");
  if (password.length < 12 || password.length > 72) return back(equipe.invitation.short);
  if (password !== form.get("confirm")) return back(equipe.invitation.mismatch);
  const supabase = await teamClient();
  const { data } = await supabase.auth.getUser();
  const before = (await supabase.auth.getSession()).data.session;
  // Seulement une session ouverte par le code reçu par e-mail
  if (!data.user || !before || (await stateOf(before.access_token)) !== "password_required")
    return { step: "email", error: t.expired };
  const code = field(form, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return back(equipe.login.badCode);
  if (!(await allowTry(`totp:${data.user.id}`))) return back(equipe.login.tooMany);
  let accepted = false;
  for (const factor of (await supabase.auth.mfa.listFactors()).data?.totp ?? []) {
    accepted = !(await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })).error;
    if (accepted) break;
  }
  if (!accepted) return back(equipe.login.badCode);
  await adminClient().rpc("verify_ok", { p_target: attempts(`totp:${data.user.id}`) });

  const session = (await supabase.auth.getSession()).data.session;
  if (!session) return { step: "email", error: t.expired };
  const updated = await adminClient().auth.admin.updateUserById(data.user.id, { password });
  if (updated.error) return back(equipe.login.failed);
  // Journal (ignoré tant que la migration n'est pas appliquée), puis toutes les sessions du compte sont fermées
  await supabase.rpc("log_my_password_reset");
  await adminClient().auth.admin.signOut(session.access_token, "global");
  await supabase.auth.signOut({ scope: "local" });
  await adminClient().rpc("verify_ok", { p_target: attempts(data.user.email!) });
  redirect("/equipe/connexion?pret=2");
}
