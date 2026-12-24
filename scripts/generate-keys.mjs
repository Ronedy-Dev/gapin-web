// Ajoute à .env.local les clés manquantes, sans jamais toucher à celles qui existent.
// Perdre GAPIN_ENCRYPTION_KEY_V1, c'est perdre tous les numéros et toutes les pièces : gardez-en une copie sûre.
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const FILE = ".env.local";
const key = () => randomBytes(32).toString("base64");
const wanted = {
  GAPIN_ENCRYPTION_KEY_V1: key,
  GAPIN_HMAC_KEY: key,
  CRON_SECRET: () => randomBytes(32).toString("hex"),
  SEND_SMS_HOOK_SECRET: () => `v1,whsec_${key()}`,
};
const current = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const added = Object.keys(wanted).filter((name) => !new RegExp(`^${name}=.+`, "m").test(current));
if (added.length) {
  const gap = current && !current.endsWith("\n") ? "\n" : "";
  appendFileSync(FILE, gap + added.map((name) => `${name}=${wanted[name]()}\n`).join(""), { mode: 0o600 });
}
// Les valeurs ne s'affichent jamais
console.log(added.length ? `Clés ajoutées à ${FILE} : ${added.join(", ")}` : "Toutes les clés sont déjà là.");
