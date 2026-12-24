import { z } from "zod";
import { isSameOrigin } from "@/server/csrf";
import { ApiError, handle, readJson } from "@/server/http";
import { clientIp, hashIp } from "@/server/login";
import { adminClient } from "@/server/supabase-admin";

const ids = z.array(z.guid()).max(20);
const body = z.strictObject({ products: ids, shops: ids });

/** Lot de fiches vues. Sans compte et sans réponse : un échec ne doit jamais gêner la visite. */
export const POST = handle(async (request: Request) => {
  if (!isSameOrigin(request)) throw new ApiError(403, "not_allowed");
  const { products, shops } = await readJson(request, body);
  if (products.length || shops.length) {
    const { error } = await adminClient().rpc("record_views", {
      p_products: products,
      p_shops: shops,
      p_ip: hashIp(await clientIp()) as string,
    });
    if (error) console.error("views_error", error.code);
  }
  return new Response(null, { status: 204 });
});
