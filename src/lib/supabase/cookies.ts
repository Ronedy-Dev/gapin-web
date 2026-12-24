export const sessionCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
} as const;

const NINETY_DAYS = 60 * 60 * 24 * 90;

/** La bibliothèque impose 400 jours ; le cahier des charges en prévoit 90. */
export function capMaxAge<T extends { maxAge?: number }>(options: T): T {
  return options.maxAge ? { ...options, maxAge: Math.min(options.maxAge, NINETY_DAYS) } : options;
}

export type SessionCookie = {
  options:
    | typeof sessionCookie
    | (Omit<typeof sessionCookie, "sameSite"> & { sameSite: "strict"; name: string; path: string });
  cap: <T extends { maxAge?: number }>(options: T) => T;
};
export const siteSessionCookie: SessionCookie = { options: sessionCookie, cap: capMaxAge };
