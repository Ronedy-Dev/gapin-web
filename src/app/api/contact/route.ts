import { z } from "zod";
import { requireUser } from "@/server/auth";
import { openText, whatsappContext } from "@/server/fields";
import { ApiError, fromDb, handle, json, readJson } from "@/server/http";
import { whatsappLink } from "@/server/phone";

const body = z.strictObject({ sellerId: z.uuid(), productId: z.uuid().nullish() });

type Row = { whatsapp_enc: string; product_title: string | null; price: number | null; currency: string | null };

export const POST = handle(async (request: Request) => {
  const { supabase } = await requireUser(request, "client");
  const { sellerId, productId } = await readJson(request, body);
  // La base vérifie le compte, la boutique et les limites, puis enregistre le contact
  const { data, error } = await supabase.rpc("contact_seller", {
    p_seller: sellerId,
    p_product: productId ?? undefined,
  });
  if (error) throw fromDb(error);
  const row = (data as Row[])[0];
  if (!row) throw new ApiError(404, "not_found");
  const phone = openText(whatsappContext(sellerId), row.whatsapp_enc);
  const product = row.product_title
    ? { title: row.product_title, price: row.price, currency: row.currency ?? "XAF" }
    : null;
  return json({ url: whatsappLink(phone, product) });
});
