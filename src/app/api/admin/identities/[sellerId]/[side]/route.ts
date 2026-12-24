import { requireUser } from "@/server/auth";
import { decrypt } from "@/server/crypto";
import { serverEnv } from "@/server/env";
import { fileContext } from "@/server/fields";
import { ApiError, handle } from "@/server/http";
import { openIdentity } from "@/server/identity";
import { adminClient } from "@/server/supabase-admin";

type Params = { params: Promise<{ sellerId: string; side: string }> };

// Déchiffrée à la volée, jamais mise en cache, jamais d'URL de stockage
export const GET = handle(async (request: Request, { params }: Params) => {
  const { supabase } = await requireUser(request);
  const { sellerId, side } = await params;
  if (side !== "front" && side !== "back" && side !== "selfie") throw new ApiError(404, "not_found");
  const identity = await openIdentity(supabase, sellerId);
  const key = identity[`${side}_key`];
  if (!key) throw new ApiError(404, "not_found");
  const { data, error } = await adminClient().storage.from("identities").download(key);
  if (error) throw new ApiError(502, "storage_error");
  const image = decrypt(serverEnv().keyRing, fileContext(key), Buffer.from(await data.arrayBuffer()));
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": "inline",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
