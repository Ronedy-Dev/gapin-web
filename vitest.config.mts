import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: { alias: { "server-only": path("./tests/stubs/server-only.ts"), "@": path("./src") } },
  test: { include: ["src/**/*.test.ts"] },
});
