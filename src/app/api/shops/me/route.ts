import { z } from "zod";
import { requireUser } from "@/server/auth";
import { hashOf, sealText, toBytea, whatsappContext } from "@/server/fields";
import { fromDb, handle, json, readJson } from "@/server/http";
import { phoneE164 } from "@/server/phone";
import { myShopId } from "@/server/shop";
import { adminClient } from "@/server/supabase-admin";

const body = z
  .strictObject({
    name: z.string().trim().min(2).max(80).optional(),
    marketId: z.uuid().optional(),
    whatsapp: phoneE164.optional(),
  })
  .refine((v) => Object.keys(v).length > 0);

// Nom, marché ou WhatsApp : la boutique est retirée jusqu'à revérification (règle appliquée par la base)
export const PATCH = handle(async (request: Request) => {
  const { supabase, userId } = await requireUser(request);
  const input = await readJson(request, body);
  const id = await myShopId(supabase);
  const { error } = await adminClient().rpc("change_shop_identity", {
    p_user: userId,
    p_name: (input.name ?? null) as string,
    p_market: (input.marketId ?? null) as string,
    p_whatsapp: (input.whatsapp ? sealText(whatsappContext(id), input.whatsapp) : null) as string,
    p_whatsapp_hmac: (input.whatsapp ? toBytea(hashOf("phone", input.whatsapp)) : null) as string,
  });
  if (error) throw fromDb(error);
  return json({ id });
});
