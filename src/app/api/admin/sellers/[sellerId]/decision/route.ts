import { z } from "zod";
import { requireUser } from "@/server/auth";
import { fromDb, handle, json, readJson } from "@/server/http";

const body = z.strictObject({
  decision: z.enum(["approved", "rejected", "resubmit", "warned", "suspended", "banned", "restored"]),
  reason: z.string().trim().max(500).nullish(),
});

type Params = { params: Promise<{ sellerId: string }> };

export const POST = handle(async (request: Request, { params }: Params) => {
  const { supabase } = await requireUser(request);
  const sellerId = z.uuid().parse((await params).sellerId);
  const { decision, reason } = await readJson(request, body);
  const { error } = await supabase.rpc("decide_seller", {
    p_seller: sellerId,
    p_decision: decision,
    p_reason: reason ?? undefined,
  });
  if (error) throw fromDb(error);
  return json({ ok: true });
});
