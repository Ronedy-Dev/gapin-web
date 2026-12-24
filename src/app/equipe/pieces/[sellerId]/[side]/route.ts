import { isSameOrigin } from "@/server/csrf";
import { ApiError, handle } from "@/server/http";
import { identityImage } from "@/server/identity";
import { teamClient } from "@/server/staff";

type Params = { params: Promise<{ sellerId: string; side: string }> };

/** Image d'une pièce pour les écrans du back-office : la base exige le droit « ids » et journalise. */
export const GET = handle(async (request: Request, { params }: Params) => {
  if (!isSameOrigin(request)) throw new ApiError(403, "cross_origin");
  const { sellerId, side } = await params;
  return identityImage(await teamClient(), sellerId, side);
});
