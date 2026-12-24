import { z } from "zod";

// Valeurs publiques (visibles dans le navigateur)
export function publicEnv() {
  return z.object({ url: z.url(), publishableKey: z.string().min(1) }).parse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}
