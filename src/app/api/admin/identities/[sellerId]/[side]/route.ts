import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { identityImage } from "@/server/identity";

type Params = { params: Promise<{ sellerId: string; side: string }> };

export const GET = handle(async (request: Request, { params }: Params) => {
  const { supabase } = await requireUser(request);
  const { sellerId, side } = await params;
  return identityImage(supabase, sellerId, side);
});
