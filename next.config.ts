import path from "node:path";
import type { NextConfig } from "next";

// L'anti-robot Cloudflare n'est autorisé que s'il est activé
const turnstile = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? " https://challenges.cloudflare.com" : "";

// 'unsafe-inline' reste nécessaire aux pages publiques rendues à l'avance (React échappe tout texte affiché).
// Le back-office (/equipe) a sa règle stricte à jeton unique, posée par src/proxy.ts.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}${turnstile}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `frame-src ${turnstile || "'none'"}`,
  `connect-src 'self'${turnstile}`,
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
];

const nextConfig: NextConfig = {
  // L'optimiseur ne sert que les logos : les photos de produits passent toujours par le contrôle de /photos
  images: { localPatterns: [{ pathname: "/brand/**", search: "" }] },
  cacheComponents: true,
  // Une photo de produit par envoi, déjà compressée par le navigateur
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  partialPrefetching: true,
  poweredByHeader: false,
  headers: async () => [
    { source: "/:path*", headers: securityHeaders },
    { source: "/((?!equipe$|equipe/).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
  ],
  turbopack: {
    // Des fichiers de verrouillage traînent dans le dossier personnel : on fixe la racine sur ce projet
    root: path.resolve(__dirname),
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
