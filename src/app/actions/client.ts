"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorText } from "@/i18n";
import { COUNTRY_COOKIE } from "@/lib/country";
import { createClient } from "@/lib/supabase/server";
import { countries } from "@/server/catalog";
import { SELLER_KINDS } from "@/lib/space";
import { getSession } from "@/server/session";
import { userClient } from "@/server/auth";
import { withFreshCode, type Confirmation } from "@/server/confirm";
import { openText, whatsappContext } from "@/server/fields";
import { whatsappLink } from "@/server/phone";

type Result = { ok: true } | { error: string };
const id = z.guid();
/** Les gestes de client ne valent que depuis l'espace client. */
const asClient = async () => (await getSession())?.space === "client";

/** Erreur lisible pour l'utilisateur ; le détail technique reste sur le serveur. */
function failure(error: { code?: string; message: string }): { error: string } {
  if (error.code === "23505") return { error: errorText("already_exists") };
  if (error.code === "42501") return { error: errorText("not_allowed") };
  return { error: errorText(error.message) };
}

export async function chooseCountry(form: FormData) {
  const code = String(form.get("country") ?? "");
  if ((await countries()).some((c) => c.code === code)) {
    (await cookies()).set(COUNTRY_COOKIE, code, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  redirect("/");
}

/** Favori ou vendeur suivi : la base vérifie que la ligne est bien celle de l'utilisateur. */
export async function toggle(kind: "favorite" | "follow", target: string, on: boolean): Promise<Result> {
  if (!id.safeParse(target).success) return { error: errorText(undefined) };
  if (!(await asClient())) return { error: errorText("not_allowed") };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: errorText("not_allowed") };
  const user_id = data.user.id;
  const { error } =
    kind === "favorite"
      ? on
        ? await supabase.from("favorites").insert({ user_id, product_id: target })
        : await supabase.from("favorites").delete().eq("user_id", user_id).eq("product_id", target)
      : on
        ? await supabase.from("follows").insert({ user_id, seller_id: target })
        : await supabase.from("follows").delete().eq("user_id", user_id).eq("seller_id", target);
  if (error && error.code !== "23505") return failure(error);
  refresh();
  return { ok: true };
}

/** Enregistre le contact et renvoie le lien WhatsApp : le numéro n'est jamais dans la page. */
export async function contactSeller(
  sellerId: string,
  productId: string,
  size: string | null,
): Promise<{ url: string } | { error: string }> {
  const input = z.object({ sellerId: id, productId: id }).safeParse({ sellerId, productId });
  if (!input.success) return { error: errorText(undefined) };
  if (!(await asClient())) return { error: errorText("not_allowed") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("contact_seller", { p_seller: sellerId, p_product: productId });
  if (error) return failure(error);
  const row = data[0];
  if (!row) return { error: errorText("not_found") };
  // La taille vient de l'écran : seules celles du produit sont acceptées
  const { data: p } = await supabase
    .from("products")
    .select("sizes, categories(slug)")
    .eq("id", productId)
    .maybeSingle();
  return {
    url: whatsappLink(openText(whatsappContext(sellerId), row.whatsapp_enc), {
      title: row.product_title,
      price: row.price,
      currency: row.currency,
      size: size && p?.sizes.includes(size) ? size : null,
      shoes: p?.categories?.slug === "chaussures",
    }),
  };
}

export async function report(type: "product" | "seller" | "review", target: string, form: FormData): Promise<Result> {
  const input = z
    .object({ target: id, reason: z.coerce.number().int().positive(), comment: z.string().trim().max(1000) })
    .safeParse({ target, reason: form.get("reason"), comment: form.get("comment") ?? "" });
  if (!input.success || !["product", "seller", "review"].includes(type)) return { error: errorText(undefined) };
  if (type !== "review" && !(await asClient())) return { error: errorText("not_allowed") };
  const { error } = await (
    await createClient()
  ).rpc("create_report", {
    p_type: type,
    p_target: input.data.target,
    p_reason: input.data.reason,
    p_comment: (input.data.comment || null) as string,
  });
  return error ? failure(error) : { ok: true };
}

export async function rate(productId: string, form: FormData): Promise<Result> {
  const input = z
    .object({ productId: id, rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(1000) })
    .safeParse({ productId, rating: form.get("rating"), comment: form.get("comment") ?? "" });
  if (!input.success) return { error: errorText(undefined) };
  if (!(await asClient())) return { error: errorText("not_allowed") };
  const { error } = await (
    await createClient()
  ).rpc("create_review", {
    p_product: input.data.productId,
    p_rating: input.data.rating,
    p_comment: (input.data.comment || null) as string,
  });
  if (error) return failure(error);
  refresh();
  return { ok: true };
}

/** Ne marque que les notifications affichées dans l'espace ouvert. */
export async function markNotificationsRead() {
  const space = (await getSession())?.space;
  if (!space) return;
  // La base ne laisse marquer que les siennes, et seulement la date de lecture
  const update = (await createClient())
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  await (space === "seller"
    ? update.in("kind", [...SELLER_KINDS, "message"])
    : update.not("kind", "in", `(${SELLER_KINDS.join(",")})`));
}

export async function signOut(): Promise<Result> {
  await (await createClient()).auth.signOut({ scope: "local" });
  refresh();
  return { ok: true };
}

/** Supprimer son compte exige un nouveau code. Une boutique ouverte bloque avant tout envoi. */
export async function closeAccount(code: string): Promise<Result | Confirmation> {
  const supabase = await createClient();
  const [{ data }, session] = await Promise.all([supabase.auth.getUser(), getSession()]);
  if (!data.user) return { error: errorText("not_allowed") };
  if (session?.shop) return { error: errorText("shop_open") };
  return withFreshCode(data.user, String(code).replace(/\s/g, ""), async (token) => {
    const { error } = await userClient(token).rpc("close_my_account");
    if (error) return failure(error);
    await supabase.auth.signOut({ scope: "local" });
    refresh();
    return { ok: true as const };
  });
}
