import { NextResponse, userAgent, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { teamCsp, teamSessionCookie } from "@/lib/supabase/team-cookie";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/equipe" || path.startsWith("/equipe/")) return team(request, path);
  // Premier lancement : langue et pays, une seule fois. Un lien partagé et les moteurs de recherche y échappent.
  if (request.nextUrl.pathname === "/" && !request.cookies.has("gapin_pays") && !userAgent(request).isBot)
    return NextResponse.redirect(new URL("/bienvenue", request.url));
  return updateSession(request);
}

/** Back-office : sa propre session et une règle de sécurité stricte, avec un jeton neuf à chaque page. */
async function team(request: NextRequest, path: string) {
  // Les images de pièces portent leur propre règle, encore plus stricte
  if (path.startsWith("/equipe/pieces/")) return updateSession(request, teamSessionCookie);
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = teamCsp(nonce);
  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", csp); // Next.js y lit le jeton et le pose sur ses scripts
  const response = await updateSession(request, teamSessionCookie);
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|hors-ligne$|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)",
  ],
};
