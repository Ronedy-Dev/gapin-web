import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handle, json, readJson } from "@/server/http";
import { phoneE164 } from "@/server/phone";
import { changeShop, myShopId } from "@/server/shop";

const body = z
  .strictObject({
    name: z.string().trim().min(2).max(80).optional(),
    marketId: z.uuid().optional(),
    whatsapp: phoneE164.optional(),
  })
  .refine((v) => Object.keys(v).length > 0);

// Nom, marché ou WhatsApp : la boutique est retirée jusqu'à revérification (règle appliquée par la base)
export const PATCH = handle(async (request: Request) => {
  const { supabase, userId } = await requireUser(request, "seller");
  const input = await readJson(request, body);
  const id = await myShopId(supabase);
  await changeShop(userId, id, input);
  return json({ id });
});
