import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { THUMB } from "@/lib/photos";
import { adminClient } from "./supabase-admin";

/*
 * Les photos sont dans un stockage PRIVÉ. Avant chaque envoi, la base dit si le demandeur voit la photo
 * (mêmes règles que pour la fiche produit) : boutique fermée ou suspendue, produit masqué ou retiré,
 * photo supprimée, le lien ne répond plus. Une photo publique est gardée 5 minutes par le réseau de
 * diffusion et par le navigateur : c'est le délai maximal pour que la coupure prenne effet partout.
 */
const KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[A-Za-z0-9_-]+\.webp$/;
const AGE = 300;

type Client = SupabaseClient<Database>;

async function sees(client: Client, key: string) {
  const { data, error } = await client.from("product_images").select("id").eq("storage_key", key).limit(1);
  if (error) throw new Error(`photo_${error.code}`);
  return data.length > 0;
}

function visitor(): Client {
  const { url, publishableKey } = publicEnv();
  return createClient<Database>(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Jamais gardée : la même adresse peut répondre à son vendeur et pas aux autres
const missing = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/** `session` : le compte connecté, consulté seulement si la photo n'est pas publique. */
export async function servePhoto(request: Request, parts: string[], session: () => Promise<Client>) {
  const key = parts.join("/");
  if (!KEY.test(key)) return missing();
  const open = await sees(visitor(), key);
  if (!open && !(await sees(await session(), key))) return missing();

  const small = new URL(request.url).searchParams.get("l") === String(THUMB);
  // Un fichier ne change jamais sous le même nom : le navigateur redemande, le site répond « inchangé »
  const etag = `"${parts[2]!.slice(0, -5)}-${small ? THUMB : 0}"`;
  const headers = new Headers({
    ETag: etag,
    "Cache-Control": `${open ? "public" : "private"}, max-age=${AGE}, must-revalidate`,
  });
  if (open) headers.set("Vercel-CDN-Cache-Control", `max-age=${AGE}`);
  if (request.headers.get("if-none-match")?.replace(/^W\//, "") === etag) {
    return new Response(null, { status: 304, headers });
  }

  const file = await adminClient().storage.from("products").download(key);
  if (file.error) return missing();
  let image: Buffer = Buffer.from(await file.data.arrayBuffer());
  if (small) {
    image = await sharp(image)
      .resize({ width: THUMB, height: THUMB, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
  }
  headers.set("Content-Type", "image/webp");
  return new Response(new Uint8Array(image), { headers });
}
