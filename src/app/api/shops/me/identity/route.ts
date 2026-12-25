import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { recordConsent } from "@/server/consent";
import { encrypt, normalizeId } from "@/server/crypto";
import { serverEnv } from "@/server/env";
import { fileContext, hashOf, idNumberContext, sealText, toBytea } from "@/server/fields";
import { ApiError, fromDb, handle, json } from "@/server/http";
import { identityOpen } from "@/server/identity";
import { reencodeImage } from "@/server/images";
import { myShopId } from "@/server/shop";
import { adminClient } from "@/server/supabase-admin";

const MAX_BODY = 4_400_000; // limite de Vercel : 4,5 Mo ; l'appli compresse avant l'envoi
const fields = z.object({
  idType: z.enum(["cni", "passport", "residence_permit", "driving_licence"]),
  idNumber: z
    .string()
    .trim()
    .max(40)
    .refine((v) => normalizeId(v).length >= 4),
  expiry: z.iso.date().optional(),
});

export const POST = handle(async (request: Request) => {
  const { supabase, userId } = await requireUser(request, "seller");
  if (!identityOpen() && (await supabase.rpc("my_test_account")).data !== true)
    throw new ApiError(503, "identity_closed");
  const length = Number(request.headers.get("content-length"));
  if (!length || length > MAX_BODY) throw new ApiError(413, "too_large");
  const sellerId = await myShopId(supabase); // avant tout travail coûteux

  const form = await request.formData().catch(() => {
    throw new ApiError(400, "invalid_data");
  });
  const input = fields.parse({
    idType: form.get("idType"),
    idNumber: form.get("idNumber"),
    expiry: form.get("expiry") || undefined,
  });

  // Version du texte d'accord affiché : enregistrée avant tout envoi de photo
  const consent = form.get("consent");
  if (typeof consent !== "string" || !consent) throw new ApiError(400, "consent_required");
  await recordConsent(userId, "identity", consent);

  const sides = input.idType === "passport" ? ["front", "selfie"] : ["front", "back", "selfie"];
  const env = serverEnv();
  const files = await Promise.all(
    sides.map(async (side) => {
      const file = form.get(side);
      if (!(file instanceof File)) throw new ApiError(400, `missing_${side}`);
      const image = await reencodeImage(Buffer.from(await file.arrayBuffer()));
      const key = `${sellerId}/${randomUUID()}.bin`;
      return { side, key, data: encrypt(env.keyRing, fileContext(key), image) };
    }),
  );

  const admin = adminClient();
  const bucket = admin.storage.from("identities");
  const uploaded: string[] = [];
  try {
    for (const f of files) {
      const { error } = await bucket.upload(f.key, f.data, { contentType: "application/octet-stream" });
      if (error) throw new ApiError(502, "storage_error");
      uploaded.push(f.key);
    }
    const keyOf = (side: string) => files.find((f) => f.side === side)?.key ?? null;
    const { error } = await admin.rpc("submit_identity", {
      p_user: userId,
      p_seller: sellerId,
      p_type: input.idType,
      p_number_enc: sealText(idNumberContext(sellerId), input.idNumber),
      p_number_hmac: toBytea(hashOf("id_number", input.idNumber)),
      p_expiry: (input.expiry ?? null) as string,
      p_front: keyOf("front")!,
      p_back: keyOf("back") as string,
      p_selfie: keyOf("selfie")!,
      p_key_version: env.keyRing.current,
    });
    if (error) throw fromDb(error);
  } catch (e) {
    if (uploaded.length) await bucket.remove(uploaded); // pas de pièce orpheline
    throw e;
  }
  return json({ status: "pending" }, 201);
});
