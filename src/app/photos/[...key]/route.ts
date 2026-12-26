import { createClient } from "@/lib/supabase/server";
import { servePhoto } from "@/server/photos";

// Site public et espace vendeur : un visiteur voit les photos en ligne, un vendeur aussi les siennes
export async function GET(request: Request, { params }: RouteContext<"/photos/[...key]">) {
  return servePhoto(request, (await params).key, createClient);
}
