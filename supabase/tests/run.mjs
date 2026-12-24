// Attaque la base locale (npm run db:start), dans une transaction annulée à la fin : rien ne reste.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const db = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/@(127\.0\.0\.1|localhost):/.test(db)) throw new Error("Tests réservés à une base locale");
const file = fileURLToPath(new URL("01_attacks.sql", import.meta.url));
// psql de cette machine, sinon celui du conteneur Supabase (Windows n'a souvent pas psql)
const local = spawnSync("psql", ["--version"]).status === 0;
const name = "supabase_db_gapin-web";
const { readFileSync } = await import("node:fs");
const [cmd, args] = local
  ? ["psql", [db, "-qAt", "-f", "-"]]
  : ["docker", ["exec", "-i", name, "psql", "-U", "postgres", "-qAt", "-f", "-"]];
const run = spawnSync(cmd, args, { input: readFileSync(file), encoding: "utf8", maxBuffer: 1e8 });
const lines = `${run.stdout}\n${run.stderr}`.match(/(PASS|FAIL|ERROR|FATAL).*/g) ?? [];
const bad = lines.filter((l) => !l.startsWith("PASS"));
bad.forEach((l) => console.log(l));
const passed = lines.length - bad.length;
console.log(`Base : ${passed} réussis, ${bad.length} échec(s)`);
process.exit(bad.length || !passed || !run.stdout.includes("FIN DES TESTS") ? 1 : 0);
