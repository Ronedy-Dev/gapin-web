// Lance le site construit (npm run build), rejoue le parcours complet, puis l'arrête.
import { spawn } from "node:child_process";
import { mkdirSync, openSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const LOG = ".next/e2e.log";
mkdirSync(".next", { recursive: true });
writeFileSync(LOG, "");
const fd = openSync(LOG, "a");
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
// 0.0.0.0 : le conteneur de Supabase doit pouvoir joindre le hook d'envoi
const site = spawn(process.execPath, [next, "start", "-p", "3000", "-H", "0.0.0.0"], { stdio: ["ignore", fd, fd] });
let code = 1;
try {
  for (let i = 0; ; i++) {
    if (site.exitCode !== null) throw new Error("Le site ne démarre pas. Le port 3000 est-il déjà pris ?");
    if (await fetch("http://localhost:3000").catch(() => null)) break;
    if (i > 60) throw new Error("Le site ne répond pas");
    await new Promise((r) => setTimeout(r, 500));
  }
  code = await new Promise((resolve) =>
    spawn(process.execPath, ["tests/e2e/api.mjs"], { stdio: "inherit" }).on("exit", (c) => resolve(c ?? 1)),
  );
} catch (e) {
  console.error(e.message);
} finally {
  site.kill();
}
process.exit(code);
