import "server-only";
import { cookies } from "next/headers";
import { countries, type Country } from "@/server/catalog";

export const COUNTRY_COOKIE = "gapin_pays";

/** Pays choisi par le visiteur ; sinon le premier pays ouvert. */
export async function currentCountry(): Promise<{ country: Country; open: Country; all: Country[] }> {
  const chosen = (await cookies()).get(COUNTRY_COOKIE)?.value;
  const all = await countries();
  const open = all.find((c) => c.status === "open") ?? all[0];
  if (!open) throw new Error("no_country");
  return { country: all.find((c) => c.code === chosen) ?? open, open, all };
}
