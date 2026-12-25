"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

/*
 * Sanctions et signalements. Droit et pays sont vérifiés par la base à chaque appel,
 * et chaque action y est inscrite au journal.
 */
export type Moderated = { error?: string; done?: string };

const t = equipe.moderation;
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const explain = (message: string): Moderated => ({ error: t.errors[message] ?? t.failed });

const sanctionInput = z.object({
  seller: z.guid(),
  decision: z.enum(["warned", "suspended", "banned", "restored", "resubmit"]),
  reason: z.string().max(500),
});

export async function sanction(_prev: Moderated, form: FormData): Promise<Moderated> {
  const { supabase } = await requireStaff();
  const input = sanctionInput.safeParse({
    seller: field(form, "seller"),
    decision: field(form, "decision"),
    reason: field(form, "reason"),
  });
  if (!input.success) return { error: t.failed };
  const { seller, decision, reason } = input.data;
  // Un bannissement bloque le compte, le numéro et la pièce : il se confirme
  if (decision === "banned" && form.get("confirmed") !== "on") return { error: t.needConfirm };
  const { error } = await supabase.rpc("decide_seller", { p_seller: seller, p_decision: decision, p_reason: reason });
  if (error) return explain(error.message);
  refresh();
  return { done: t.done[decision] };
}

const reportInput = z.object({
  type: z.enum(["seller", "product", "review"]),
  target: z.guid(),
  upto: z.string().max(40),
  decision: z.enum(["remove", "restore", "dismiss", "done"]),
  reason: z.string().min(3).max(500),
});

export async function settleReports(_prev: Moderated, form: FormData): Promise<Moderated> {
  const { supabase } = await requireStaff();
  const input = reportInput.safeParse({
    type: field(form, "type"),
    target: field(form, "target"),
    upto: field(form, "upto"),
    decision: field(form, "decision"),
    reason: field(form, "reason"),
  });
  if (!input.success) return { error: t.errors.reason_required };
  const { type, target, upto, decision, reason } = input.data;

  // Seuls les signalements affichés sont classés : un nouveau, arrivé entre-temps, reste dans la file
  const open = await supabase
    .from("reports")
    .select("id")
    .eq("target_type", type)
    .eq("target_id", target)
    .neq("status", "closed")
    .lte("created_at", upto);
  if (open.error || !open.data.length) return { error: t.errors.bad_status };

  if (decision === "remove" || decision === "restore") {
    const remove = decision === "remove";
    const acted =
      type === "product"
        ? await supabase.rpc("moderate_product", { p_product: target, p_remove: remove, p_reason: reason })
        : type === "review"
          ? await supabase.rpc("moderate_review", { p_review: target, p_hide: remove, p_reason: reason })
          : null;
    if (!acted) return { error: t.failed };
    if (acted.error) return explain(acted.error.message);
  }
  for (const report of open.data) {
    const closed = await supabase.rpc("handle_report", {
      p_report: report.id,
      p_status: "closed",
      p_resolution: reason,
    });
    if (closed.error) return explain(closed.error.message);
  }
  refresh();
  return { done: t.settled };
}

const closeInput = z.object({ seller: z.guid(), name: z.string().max(80), reason: z.string().max(500) });

/** Fermeture à la demande du vendeur : la base exige le droit, le nom exact et un motif. Sans retour. */
export async function closeShop(_prev: Moderated, form: FormData): Promise<Moderated> {
  const { supabase } = await requireStaff();
  const input = closeInput.safeParse({
    seller: field(form, "seller"),
    name: field(form, "name"),
    reason: field(form, "reason"),
  });
  if (!input.success) return { error: t.failed };
  const { error } = await supabase.rpc("delete_seller", {
    p_seller: input.data.seller,
    p_confirm_name: input.data.name,
    p_reason: input.data.reason,
  });
  if (error) return explain(error.message);
  refresh();
  return { done: equipe.close.done };
}
