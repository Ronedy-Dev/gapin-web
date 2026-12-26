"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

/* Rôles et réglages : réservés au super admin. La base le revérifie et écrit chaque changement au journal. */
export type Saved = { error?: string; done?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

async function superAdmin() {
  const { supabase, staff } = await requireStaff();
  return staff.is_super ? supabase : null;
}

export async function manageRole(_prev: Saved, form: FormData): Promise<Saved> {
  const t = equipe.roles;
  const supabase = await superAdmin();
  if (!supabase) return { error: t.errors.not_allowed };
  const id = field(form, "role");
  if (id && !z.guid().safeParse(id).success) return { error: t.failed };
  const explain = (error: { code?: string; message: string }) => ({
    error: error.code === "23505" ? t.errors.name_taken : (t.errors[error.message] ?? t.failed),
  });

  if (field(form, "intent") === "delete") {
    if (form.get("confirmed") !== "on") return { error: t.needConfirm };
    const { error } = await supabase.rpc("delete_role", { p_id: id });
    if (error) return explain(error);
    refresh();
    return {};
  }
  const name = field(form, "name");
  if (name.length < 2 || name.length > 60) return { error: t.errors.name };
  const { error } = await supabase.rpc("save_role", {
    // Vide = nouveau rôle
    p_id: (id || null) as string,
    p_name: name,
    p_permissions: form.getAll("permissions").map(String),
  });
  if (error) return explain(error);
  refresh();
  return { done: t.saved };
}

export async function saveSetting(_prev: Saved, form: FormData): Promise<Saved> {
  const t = equipe.settings;
  const supabase = await superAdmin();
  if (!supabase) return { error: t.errors.not_allowed };
  if (form.get("confirmed") !== "on") return { error: t.needConfirm };
  const key = field(form, "key");
  let value: unknown;
  if (key === "code_channels") value = form.getAll("channels").map(String);
  else if (key === "test_accounts")
    value = [
      ...new Set(
        field(form, "value")
          .toLowerCase()
          .split(/[\s,;]+/),
      ),
    ].filter(Boolean);
  else if (key === "identity_purge_days") value = Number(field(form, "value"));
  else if (["terms_version", "seller_rules_version", "identity_consent_version"].includes(key))
    value = field(form, "value");
  else return { error: t.failed };
  const { error } = await supabase.rpc("update_setting", { p_key: key, p_value: value as never });
  if (error) return { error: t.errors[error.message] ?? t.failed };
  refresh();
  return { done: t.saved };
}
