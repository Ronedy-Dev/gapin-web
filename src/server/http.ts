import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

const DB_ERRORS: Record<string, number> = {
  not_allowed: 403,
  profile_required: 403,
  phone_required: 403,
  own_shop: 403,
  own_account: 403,
  own_report: 403,
  account_blocked: 403,
  not_found: 404,
  identity_required: 409,
  whatsapp_taken: 409,
  slot_taken: 409,
  role_in_use: 409,
  bad_status: 409,
  last_super_admin: 409,
  rate_limited: 429,
  bad_market: 400,
  bad_decision: 400,
  invalid_data: 400,
  country_closed: 400,
  country_required: 400,
  reason_required: 400,
  confirmation_mismatch: 400,
  terms_required: 400,
  consent_required: 400,
  consent_outdated: 409,
  id_type_refused: 400,
  expired_document: 400,
  channel_unavailable: 400,
  changed: 409,
};

/** Traduit une erreur PostgreSQL en réponse, sans jamais divulguer de détail interne. */
export function fromDb(error: { code?: string; message: string }): ApiError {
  const status = DB_ERRORS[error.message];
  if (status) return new ApiError(status, error.message);
  if (error.code === "23505") return new ApiError(409, "already_exists");
  if (error.code === "23514" || error.code === "23503") return new ApiError(400, "invalid_data");
  if (error.code === "42501") return new ApiError(403, "not_allowed");
  console.error("database_error", error.code);
  return new ApiError(500, "internal_error");
}

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      unstable_rethrow(e); // erreurs internes de Next.js (rendu statique) : à ne pas intercepter
      if (e instanceof ApiError) return json({ error: e.code }, e.status);
      if (e instanceof z.ZodError) return json({ error: "invalid_data" }, 400);
      // Pas de détail : il pourrait contenir des données personnelles
      console.error("unhandled_error", e instanceof Error ? e.name : typeof e);
      return json({ error: "internal_error" }, 500);
    }
  };
}

const MAX_JSON = 10_000;

export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ApiError(415, "json_required");
  if (Number(request.headers.get("content-length")) > MAX_JSON) throw new ApiError(413, "too_large");
  const text = await request.text();
  if (text.length > MAX_JSON) throw new ApiError(413, "too_large");
  try {
    return schema.parse(JSON.parse(text));
  } catch (e) {
    if (e instanceof SyntaxError) throw new ApiError(400, "invalid_data");
    throw e;
  }
}
