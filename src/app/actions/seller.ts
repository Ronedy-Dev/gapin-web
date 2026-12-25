"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { errorText, t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { createClient } from "@/lib/supabase/server";
import { countries } from "@/server/catalog";
import { withFreshCode } from "@/server/confirm";
import { ApiError, fromDb } from "@/server/http";
import { reencodeImage } from "@/server/images";
import { saveShopLocation } from "@/server/location";
import { loginPhone } from "@/server/phone";
import { getSession } from "@/server/session";
import { changeShop, createShop, myShopId } from "@/server/shop";
import { markSpace } from "@/server/space";
import { adminClient } from "@/server/supabase-admin";

/*
 * Actions de l'espace vendeur. Chacune repart de la session vérifiée : l'identifiant de la boutique
 * ne vient jamais du formulaire, et la base revérifie le droit (RLS et fonctions contrôlées).
 */
export type SellerResult = { ok: true; to?: string; message?: string } | { confirm: string } | { error: string };

const PHOTOS = "products";
const MAX_PHOTOS = 5;
const uuid = z.guid();
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const optional = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v || null);

/** Toute gestion de boutique exige l'espace vendeur, ouvert par une authentification. */
async function seller() {
  if ((await getSession())?.space !== "seller") throw new ApiError(403, "not_allowed");
  return account();
}

async function account() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ApiError(401, "not_allowed");
  return { supabase, userId: data.user.id, user: data.user };
}

/** Une erreur connue devient une phrase ; le reste ne dit rien de l'intérieur. */
async function run(work: () => Promise<SellerResult>): Promise<SellerResult> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof ApiError) return { error: errorText(e.code) };
    if (e instanceof z.ZodError) return { error: errorText("invalid_data") };
    console.error("seller_action_error", e instanceof Error ? e.name : typeof e);
    return { error: errorText(undefined) };
  }
}
const dbError = (error: { code?: string; message: string } | null) => {
  if (error) throw fromDb(error);
};

/** Numéro saisi sans indicatif : lu dans le pays de la boutique ; limité aux pays ouverts. */
async function whatsappNumber(value: string, country: string) {
  const open = (await countries()).filter((c) => c.status === "open").map((c) => c.code);
  const phone = loginPhone(value, country, open);
  if (!phone) throw new ApiError(400, "bad_phone");
  return phone;
}

export async function openShop(form: FormData): Promise<SellerResult> {
  return run(async () => {
    const { userId } = await account();
    const { country } = await currentCountry();
    const input = z
      .object({
        name: z.string().min(2).max(80),
        marketId: z.union([z.literal("").transform(() => null), uuid]),
        stallLocation: optional(200),
        categoryId: uuid,
      })
      .parse({
        name: text(form, "name"),
        marketId: text(form, "marketId"),
        stallLocation: text(form, "stallLocation"),
        categoryId: text(form, "categoryId"),
      });
    const whatsapp = await whatsappNumber(text(form, "whatsapp"), country.code);
    if (form.get("sellerRules") !== "on") throw new ApiError(400, "consent_required");
    await createShop(userId, { ...input, country: country.code, whatsapp }, text(form, "rulesVersion"));
    await markSpace("seller"); // boutique ouverte dans cette session : pas de second code
    return { ok: true, to: "/ma-boutique/verification" };
  });
}

/** Présentation : sans revérification. La base n'accepte que les colonnes prévues, sur sa propre boutique. */
export async function savePresentation(form: FormData): Promise<SellerResult> {
  return run(async () => {
    const { supabase } = await seller();
    const id = await myShopId(supabase);
    const input = z
      .object({
        description: optional(1000),
        stall_location: optional(200),
        opening_hours: optional(120),
        main_category_id: uuid,
      })
      .parse({
        description: text(form, "description"),
        stall_location: text(form, "stallLocation"),
        opening_hours: text(form, "hours"),
        main_category_id: text(form, "categoryId"),
      });
    const { data, error } = await supabase.from("sellers").update(input).eq("id", id).select("id");
    dbError(error);
    if (!data?.length) throw new ApiError(403, "not_allowed");
    refresh();
    return { ok: true, message: t.seller.saved };
  });
}

/** Une seule réponse publique par avis : la base vérifie que l'avis vise sa boutique. */
export async function replyReview(reviewId: string, form: FormData): Promise<SellerResult> {
  return run(async () => {
    const { supabase } = await seller();
    const reply = z.string().min(2).max(1000).parse(text(form, "reply"));
    const { error } = await supabase.rpc("reply_review", { p_review: uuid.parse(reviewId), p_reply: reply });
    dbError(error);
    refresh();
    return { ok: true, message: t.seller.reviews.sent };
  });
}

/** Adresse et position, chiffrées : sans revérification, le changement est inscrit au journal. */
export async function saveLocation(form: FormData): Promise<SellerResult> {
  return run(async () => {
    const { supabase, userId } = await seller();
    const id = await myShopId(supabase);
    const input = z
      .object({
        address: z.string().max(300),
        position: z.union([z.literal(""), z.string().regex(/^-?([0-8]?\d|90)\.\d{5},-?(1[0-7]\d|180|\d?\d)\.\d{5}$/)]),
      })
      .parse({ address: text(form, "address"), position: text(form, "position") });
    await saveShopLocation(userId, id, input);
    refresh();
    return { ok: true, message: t.seller.saved };
  });
}

/**
 * Nom, marché ou WhatsApp : la base retire la boutique jusqu'à revérification. Seul ce qui change est envoyé.
 * Un nouveau numéro WhatsApp exige en plus un nouveau code, avant tout changement.
 */
export async function saveIdentity(form: FormData): Promise<SellerResult> {
  return run(async () => {
    const { supabase, userId, user } = await seller();
    const id = await myShopId(supabase);
    const current = await supabase.from("sellers").select("shop_name, market_id, country_code").eq("id", id).single();
    dbError(current.error);
    const shop = current.data!;
    const name = z.string().min(2).max(80).parse(text(form, "name"));
    const marketId = text(form, "marketId");
    const number = text(form, "whatsapp");
    const change = {
      name: name === shop.shop_name ? undefined : name,
      marketId: marketId && marketId !== shop.market_id ? uuid.parse(marketId) : undefined,
      whatsapp: number ? await whatsappNumber(number, shop.country_code) : undefined,
    };
    if (!change.name && !change.marketId && !change.whatsapp) return { ok: true, message: t.seller.nothing };
    const apply = async (): Promise<SellerResult> => {
      await changeShop(userId, id, change);
      refresh();
      return { ok: true, message: t.seller.saved };
    };
    if (!change.whatsapp) return apply();
    return withFreshCode(user, text(form, "code").replace(/\s/g, ""), apply);
  });
}

const product = z.object({
  title: z.string().min(2).max(120),
  category_id: uuid,
  price: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int().min(0).max(100_000_000).nullable()),
  price_negotiable: z.boolean(),
  condition: z.enum(["new", "used_very_good", "used_good"]),
  sizes: z.string().transform((v) => list(v)),
  colors: z.string().transform((v) => list(v)),
  description: optional(2000),
});
const list = (value: string) =>
  z
    .array(z.string().max(30))
    .max(30)
    .parse([
      ...new Set(
        value
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ]);

/** Ajout (sans identifiant) ou modification. La limite de produits et la devise sont imposées par la base. */
export async function saveProduct(productId: string | null, form: FormData): Promise<SellerResult> {
  return run(async () => {
    const { supabase } = await seller();
    const sellerId = await myShopId(supabase);
    const input = product.parse({
      title: text(form, "title"),
      category_id: text(form, "categoryId"),
      price: text(form, "price"),
      price_negotiable: form.get("negotiable") === "on",
      condition: text(form, "condition"),
      sizes: text(form, "sizes"),
      colors: text(form, "colors"),
      description: text(form, "description"),
    });
    if (productId === null) {
      const id = randomUUID();
      const { error } = await supabase.from("products").insert({ id, seller_id: sellerId, ...input });
      dbError(error);
      return { ok: true, to: `/ma-boutique/produits/${id}` };
    }
    const { data, error } = await supabase
      .from("products")
      .update(input)
      .eq("id", uuid.parse(productId))
      .eq("seller_id", sellerId)
      .select("id");
    dbError(error);
    if (!data?.length) throw new ApiError(404, "not_found");
    refresh();
    return { ok: true, message: t.seller.saved };
  });
}

async function updateProduct(productId: string, values: { status?: string; deleted_at?: string }) {
  const { supabase } = await seller();
  const sellerId = await myShopId(supabase);
  const { data, error } = await supabase
    .from("products")
    .update(values)
    .eq("id", uuid.parse(productId))
    .eq("seller_id", sellerId)
    .is("deleted_at", null)
    .select("id");
  dbError(error);
  if (!data?.length) throw new ApiError(404, "not_found"); // retiré par l'équipe : intouchable
  refresh();
}

export async function setProductStatus(productId: string, status: string): Promise<SellerResult> {
  return run(async () => {
    await updateProduct(productId, { status: z.enum(["active", "hidden", "sold_out"]).parse(status) });
    return { ok: true };
  });
}

/** Suppression logique : les contacts et les avis passés restent cohérents. */
export async function deleteProduct(productId: string): Promise<SellerResult> {
  return run(async () => {
    await updateProduct(productId, { deleted_at: new Date().toISOString() });
    return { ok: true };
  });
}

export async function addPhoto(productId: string, form: FormData): Promise<SellerResult> {
  return run(async () => {
    const { supabase } = await seller();
    const sellerId = await myShopId(supabase);
    const file = form.get("photo");
    if (!(file instanceof File) || !file.size) throw new ApiError(400, "missing_photo");

    const owned = await supabase
      .from("products")
      .select("id, product_images(position)")
      .eq("id", uuid.parse(productId))
      .eq("seller_id", sellerId)
      .is("deleted_at", null)
      .neq("status", "removed")
      .maybeSingle();
    dbError(owned.error);
    if (!owned.data) throw new ApiError(404, "not_found");
    const used = owned.data.product_images.map((i) => i.position);
    const position = [...Array(MAX_PHOTOS).keys()].find((p) => !used.includes(p));
    if (position === undefined) throw new ApiError(409, "too_many_photos");

    const image = await reencodeImage(Buffer.from(await file.arrayBuffer()), "product");
    const key = `${sellerId}/${owned.data.id}/${randomUUID()}.webp`;
    const bucket = adminClient().storage.from(PHOTOS);
    const sent = await bucket.upload(key, image, { contentType: "image/webp", cacheControl: "31536000" });
    if (sent.error) throw new ApiError(502, "storage_error");
    // Écrite avec les droits du vendeur : la base vérifie encore que le produit et le dossier sont les siens
    const { error } = await supabase
      .from("product_images")
      .insert({ product_id: owned.data.id, storage_key: key, position });
    if (error) {
      await bucket.remove([key]);
      throw fromDb(error);
    }
    refresh();
    return { ok: true };
  });
}

export async function removePhoto(imageId: string): Promise<SellerResult> {
  return run(async () => {
    const { supabase } = await seller();
    await myShopId(supabase);
    // La base ne laisse supprimer que les photos de ses propres produits : la clé renvoyée est donc la sienne
    const { data, error } = await supabase
      .from("product_images")
      .delete()
      .eq("id", uuid.parse(imageId))
      .select("storage_key");
    dbError(error);
    if (!data?.length) throw new ApiError(404, "not_found");
    await adminClient()
      .storage.from(PHOTOS)
      .remove(data.map((i) => i.storage_key));
    refresh();
    return { ok: true };
  });
}
