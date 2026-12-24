import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { hashOf, sealText, toBytea, whatsappContext } from "@/server/fields";
import { fromDb, handle, json, readJson } from "@/server/http";
import { phoneE164 } from "@/server/phone";
import { adminClient } from "@/server/supabase-admin";

const body = z.strictObject({
  name: z.string().trim().min(2).max(80),
  country: z.string().regex(/^[A-Z]{2}$/),
  marketId: z.uuid().nullish(),
  stallLocation: z.string().trim().max(200).nullish(),
  whatsapp: phoneE164,
  categoryId: z.uuid().nullish(),
});

export const POST = handle(async (request: Request) => {
  const { userId } = await requireUser(request);
  const input = await readJson(request, body);
  const id = randomUUID(); // choisi ici : le numéro chiffré est lié à cette boutique
  // Fonction réservée au serveur : p_user vient de la session vérifiée, jamais du formulaire
  const { error } = await adminClient().rpc("create_my_shop", {
    p_user: userId,
    p_id: id,
    p_name: input.name,
    p_country: input.country,
    p_market: (input.marketId ?? null) as string,
    p_stall: (input.stallLocation ?? null) as string,
    p_whatsapp: sealText(whatsappContext(id), input.whatsapp),
    p_whatsapp_hmac: toBytea(hashOf("phone", input.whatsapp)),
    p_category: (input.categoryId ?? null) as string,
  });
  if (error) throw fromDb(error);
  return json({ id }, 201);
});
