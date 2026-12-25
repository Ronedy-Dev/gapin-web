import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handle, json, readJson } from "@/server/http";
import { phoneE164 } from "@/server/phone";
import { createShop } from "@/server/shop";

const body = z.strictObject({
  name: z.string().trim().min(2).max(80),
  country: z.string().regex(/^[A-Z]{2}$/),
  marketId: z.uuid().nullish(),
  stallLocation: z.string().trim().max(200).nullish(),
  whatsapp: phoneE164,
  categoryId: z.uuid().nullish(),
  sellerRules: z.string().max(30), // version des règles vendeurs affichée et acceptée
});

export const POST = handle(async (request: Request) => {
  const { userId } = await requireUser(request);
  const { sellerRules, ...shop } = await readJson(request, body);
  return json({ id: await createShop(userId, shop, sellerRules) }, 201);
});
