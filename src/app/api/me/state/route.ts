import { accountStamp } from "@/server/account-stamp";
import { handle, json } from "@/server/http";

/** Interrogée par « Ma boutique » et « Mon espace » ouverts. Lecture seule, sur la session du navigateur. */
export const GET = handle(async () => {
  const stamp = await accountStamp();
  return stamp ? json({ stamp }) : json({ error: "not_allowed" }, 403);
});
