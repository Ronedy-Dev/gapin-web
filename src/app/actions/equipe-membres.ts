"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";
import { adminClient } from "@/server/supabase-admin";
import { sealLink, type LinkType } from "@/server/team-link";

/*
 * Gestion des membres. La clé serveur crée les comptes et les liens ; CHAQUE droit est d'abord
 * vérifié par la base, avec la session du membre qui agit (droit « team », pays, jamais plus fort que soi).
 */
export type Managed = { error?: string; done?: string; link?: string };

const t = equipe.members;
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const explain = (error: { code?: string; message: string }): Managed => ({
  error: error.code === "PGRST202" ? t.notMigrated : (t.errors[error.message] ?? t.failed),
});

async function manager() {
  const { supabase, staff } = await requireStaff();
  return staff.permissions.includes("team") ? supabase : null;
}

/** Le secret est après « # » : il n'apparaît dans aucun journal de serveur. */
async function linkFor(type: LinkType, hash: string) {
  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  return `${origin}/equipe/invitation#${sealLink(type, hash)}`;
}

const invitation = z.object({
  name: z.string().min(2).max(80),
  email: z.email().max(254),
  role: z.guid(),
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(60),
});

export async function inviteMember(_prev: Managed, form: FormData): Promise<Managed> {
  const supabase = await manager();
  if (!supabase) return { error: t.errors.not_allowed };
  const input = invitation.safeParse({
    name: field(form, "name"),
    email: field(form, "email").toLowerCase(),
    role: field(form, "role"),
    countries: form.getAll("countries"),
  });
  if (!input.success) return { error: t.errors.invalid_data };
  const { name, email, role, countries } = input.data;
  const admin = adminClient().auth.admin;
  // Créé à part : une adresse déjà connue est refusée ici, et seul CE compte pourra être effacé
  const created = await admin.createUser({ email });
  if (created.error) return { error: created.error.code === "email_exists" ? t.errors.email_exists : t.failed };
  const user = created.data.user;
  const { error } = await supabase.rpc("invite_staff", {
    p_user: user.id,
    p_name: name,
    p_role: role,
    p_countries: countries,
    p_language: "fr",
  });
  if (error) {
    await admin.deleteUser(user.id);
    return explain(error);
  }
  const made = await admin.generateLink({ type: "invite", email });
  refresh();
  // Sans lien, le membre reste en attente : « Réinitialiser l’accès » en fournit un autre
  if (made.error) return { error: t.failed };
  return { link: await linkFor("invite", made.data.properties.hashed_token) };
}

export async function manageMember(_prev: Managed, form: FormData): Promise<Managed> {
  const supabase = await manager();
  if (!supabase) return { error: t.errors.not_allowed };
  const user = z.guid().safeParse(form.get("user"));
  if (!user.success) return { error: t.failed };
  const intent = field(form, "intent");

  if (intent === "save") {
    const role = z.guid().safeParse(form.get("role"));
    if (!role.success) return { error: t.errors.invalid_data };
    const { error } = await supabase.rpc("set_staff", {
      p_user: user.data,
      p_role: role.data,
      p_countries: form.getAll("countries").map(String),
      p_status: form.get("status") === "suspended" ? "suspended" : "active",
    });
    if (error) return explain(error);
    refresh();
    return { done: t.saved };
  }

  if (form.get("confirmed") !== "on") return { error: t.needConfirm };
  if (intent === "cancel") {
    const { error } = await supabase.rpc("cancel_invite", { p_user: user.data });
    if (error) return explain(error);
    refresh();
    return { done: t.cancelled };
  }
  if (intent !== "reset") return { error: t.failed };
  const { error } = await supabase.rpc("reset_staff_access", { p_user: user.data });
  if (error) return explain(error);
  const admin = adminClient().auth.admin;
  // L'ancien mot de passe ne vaut plus rien : seul le porteur du lien pourra en choisir un
  const password = `Aa1-${randomBytes(32).toString("base64url")}`;
  const updated = await admin.updateUserById(user.data, { password });
  const email = updated.data.user?.email;
  if (updated.error || !email) return { error: t.failed };
  const made = await admin.generateLink({ type: "recovery", email });
  if (made.error) return { error: t.failed };
  refresh();
  return { link: await linkFor("recovery", made.data.properties.hashed_token) };
}
