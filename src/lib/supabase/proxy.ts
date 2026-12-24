import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { siteSessionCookie, type SessionCookie } from "./cookies";

export async function updateSession(request: NextRequest, cookie: SessionCookie = siteSessionCookie) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response; // Supabase pas encore configuré

  const supabase = createServerClient(url, key, {
    cookieOptions: cookie.options,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, cookie.cap(options)));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  // Ne rien intercaler avant cet appel : il rafraîchit la session.
  await supabase.auth.getClaims();
  return response;
}
