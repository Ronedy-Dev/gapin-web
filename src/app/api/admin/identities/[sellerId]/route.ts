import { requireUser } from "@/server/auth";
import { idNumberContext, openText, whatsappContext } from "@/server/fields";
import { handle, json } from "@/server/http";
import { openIdentity } from "@/server/identity";

export const GET = handle(async (request: Request, { params }: { params: Promise<{ sellerId: string }> }) => {
  const { supabase } = await requireUser(request);
  const { sellerId } = await params;
  const identity = await openIdentity(supabase, sellerId);
  return json({
    type: identity.id_type,
    number: openText(idNumberContext(sellerId), identity.id_number_enc),
    whatsapp: identity.whatsapp_enc ? openText(whatsappContext(sellerId), identity.whatsapp_enc) : null,
    expiry: identity.id_expiry,
    decision: identity.decision,
    sides: ["front", ...(identity.back_key ? ["back"] : []), "selfie"],
  });
});
