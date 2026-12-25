"use server";

import { refresh } from "next/cache";
import { errorText, t } from "@/i18n";
import { createClient } from "@/lib/supabase/server";
import { recordConsent } from "@/server/consent";
import { ApiError } from "@/server/http";
import type { SellerResult } from "./seller";

/** Nouvel accord après un changement de texte. Seules les cases cochées sont enregistrées. */
export async function acceptTexts(form: FormData): Promise<SellerResult> {
  const { data } = await (await createClient()).auth.getUser();
  if (!data.user) return { error: t.login.expired };
  try {
    for (const kind of ["terms", "seller_rules"] as const)
      if (form.get(kind) === "on") await recordConsent(data.user.id, kind, String(form.get(`${kind}_version`) ?? ""));
  } catch (e) {
    return { error: errorText(e instanceof ApiError ? e.code : undefined) };
  }
  refresh();
  return { ok: true, message: t.seller.saved };
}
