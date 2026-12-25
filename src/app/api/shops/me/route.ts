import { z } from "zod";
import { requireUser } from "@/server/auth";
import { withFreshCode } from "@/server/confirm";
import { handle, json, readJson } from "@/server/http";
import { phoneE164 } from "@/server/phone";
import { changeShop, myShopId } from "@/server/shop";

const body = z
  .strictObject({
    name: z.string().trim().min(2).max(80).optional(),
    marketId: z.uuid().optional(),
    whatsapp: phoneE164.optional(),
    code: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  })
  .refine((v) => v.name || v.marketId || v.whatsapp);

// Nom, marché ou WhatsApp : la boutique est retirée jusqu'à revérification (règle appliquée par la base).
// Un nouveau numéro WhatsApp exige aussi un nouveau code : sans `code`, il est envoyé et la réponse est 403.
export const PATCH = handle(async (request: Request) => {
  const { supabase, userId, user } = await requireUser(request, "seller");
  const { code, ...input } = await readJson(request, body);
  const id = await myShopId(supabase);
  const apply = async () => {
    await changeShop(userId, id, input);
    return json({ id });
  };
  if (!input.whatsapp) return apply();
  const result = await withFreshCode(user, code ?? "", apply);
  if (result instanceof Response) return result;
  return "confirm" in result
    ? json({ error: "code_required", message: result.confirm }, 403)
    : json({ error: "code_refused", message: result.error }, 403);
});
