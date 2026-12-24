import { NextResponse, userAgent, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  // Premier lancement : langue et pays, une seule fois. Un lien partagé et les moteurs de recherche y échappent.
  if (request.nextUrl.pathname === "/" && !request.cookies.has("gapin_pays") && !userAgent(request).isBot)
    return NextResponse.redirect(new URL("/bienvenue", request.url));
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
