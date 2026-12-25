// Boutiques, produits et avis FICTIFS. Numéros en +241 00… : ils n'existent pas.
// Base locale par défaut. Pour une autre base de développement : node scripts/demo.mjs --projet=<référence du projet>
import { createCipheriv, createHmac, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret } = process.env;
const { GAPIN_ENCRYPTION_KEY_V1: encKey, GAPIN_HMAC_KEY: hmacKey } = process.env;
const project = process.argv.find((a) => a.startsWith("--projet="))?.slice(9);
const local = /^http:\/\/(127\.0\.0\.1|localhost):/.test(url);
if (!local && url !== `https://${project}.supabase.co`) {
  console.error("Base en ligne : ajoutez --projet=<référence> pour confirmer. Jamais sur la base de production.");
  process.exit(1);
}
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
function seal(context, text) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", Buffer.from(encKey, "base64"), iv);
  c.setAAD(Buffer.from(context));
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `\\x${Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), body]).toString("hex")}`;
}
const phoneHash = (p) =>
  `\\x${createHmac("sha256", Buffer.from(hmacKey, "base64"))
    .update(`phone:${p.slice(1)}`)
    .digest("hex")}`;

const SHOES = ["38", "39", "40", "41", "42", "43", "44"];
const CLOTHES = ["S", "M", "L", "XL"];
// Les mêmes boutiques et produits fictifs que les maquettes
const SHOPS = {
  v1: [
    "Chez Tantine Wax",
    "mont-bouet",
    "allée 3, étal 12 · repère : près de l’entrée principale",
    "Lun-sam, 7 h - 18 h",
    "pagnes-tissus",
    "2026-01-12",
  ],
  v2: [
    "Baskets Akanda Style",
    "mont-bouet",
    "allée 4, étal 27 · repère : en face de la pharmacie",
    "Lun-sam, 7 h - 18 h",
    "chaussures",
    "2026-03-05",
  ],
  v3: [
    "Élégance Akébé",
    "akebe",
    "rangée B, boutique 5 · repère : à côté du kiosque mobile money",
    "Lun-sam, 8 h - 19 h",
    "vetements-femme",
    "2026-02-18",
  ],
  v4: [
    "Mode Kids Nkembo",
    "nkembo",
    "allée 2, étal 8 · repère : derrière les vendeuses de poisson",
    "Lun-dim, 7 h - 17 h",
    "enfants",
    "2026-04-22",
  ],
};
const PRODUCTS = [
  [
    "v2",
    "Basket blanche montante",
    25000,
    "chaussures",
    "used_very_good",
    SHOES,
    [
      ["Arsène", 5, "Conforme aux photos, étal facile à trouver."],
      ["Merveille", 4, "Bonne qualité, le vendeur a répondu en dix minutes."],
    ],
  ],
  [
    "v1",
    "Pagne wax hollandais, 6 yards",
    18000,
    "pagnes-tissus",
    "new",
    [],
    [
      ["Nadège", 5, "Tissu de belle qualité, couleurs fidèles aux photos."],
      ["Chimène", 5, null],
    ],
  ],
  [
    "v1",
    "Robe pagne cintrée",
    15000,
    "vetements-femme",
    "new",
    CLOTHES,
    [
      ["Prisca", 5, "Très bien coupée."],
      ["Laure", 4, null],
    ],
  ],
  [
    "v3",
    "Chemise lin homme, manches courtes",
    9500,
    "vetements-homme",
    "new",
    CLOTHES,
    [["Yann", 5, "Léger et bien fini."]],
  ],
  ["v3", "Sac à main cuir camel", 22000, "sacs-accessoires", "new", [], [["Grâce", 5, "Vrai cuir, solide."]]],
  [
    "v4",
    "Ensemble bébé coton",
    6000,
    "enfants",
    "new",
    ["6-12 mois", "12-18 mois"],
    [
      ["Inès", 4, "Coton doux."],
      ["Boris", 5, null],
    ],
  ],
  ["v2", "Basket noire basse", 20000, "chaussures", "used_good", SHOES, [["Christian", 4, "Bon état, prix correct."]]],
  [
    "v4",
    "Robe fille de cérémonie",
    12000,
    "enfants",
    "new",
    ["4 ans", "6 ans", "8 ans"],
    [["Sandra", 4, "Taille un peu grand."]],
  ],
  ["v2", "Mocassin cuir marron", 18000, "chaussures", "new", SHOES, [["Didier", 5, null]], "sold_out"],
  ["v2", "Sandale homme", 8000, "chaussures", "new", SHOES, []],
  ["v3", "Pochette de soirée dorée", 7500, "sacs-accessoires", "new", [], [["Ornella", 4, null]]],
  ["v2", "Basket enfant à scratch", 9000, "chaussures", "used_very_good", ["30", "32", "34"], []],
];
const markets = must(await db.from("markets").select("id, slug"));
const categories = must(await db.from("categories").select("id, slug"));
const category = (slug) => categories.find((c) => c.slug === slug).id;
const { terms_version: terms, seller_rules_version: rules } = must(await db.rpc("platform_status"));
const ids = {};
let made = 0;
for (const [i, [key, [name, market, stall, hours, cat, since]]] of Object.entries(SHOPS).entries()) {
  if (must(await db.from("sellers").select("id").eq("shop_name", name)).length) continue;
  const phone = `+2410000000${i + 1}`;
  const { user } = must(await db.auth.admin.createUser({ phone: phone.slice(1), phone_confirm: true }));
  must(await db.from("profiles").insert({ id: user.id, first_name: "Démo", country_code: "GA", terms_version: terms }));
  must(await db.rpc("record_consent", { p_user: user.id, p_kind: "seller_rules", p_version: rules }));
  const id = crypto.randomUUID();
  must(
    await db.rpc("create_my_shop", {
      p_user: user.id,
      p_id: id,
      p_name: name,
      p_country: "GA",
      p_market: markets.find((m) => m.slug === market).id,
      p_stall: stall,
      p_whatsapp: seal(`seller:${id}:whatsapp`, phone),
      p_whatsapp_hmac: phoneHash(phone),
      p_category: category(cat),
    }),
  );
  must(await db.from("sellers").update({ status: "verified", opening_hours: hours, created_at: since }).eq("id", id));
  must(
    await db.from("featured_sellers").insert({
      country_code: "GA",
      seller_id: id,
      position: i + 1,
      source: "admin",
      status: "active",
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
    }),
  );
  ids[key] = id;
  made++;
}
for (const [n, [key, title, price, cat, condition, sizes, reviews, status]] of PRODUCTS.entries()) {
  if (!ids[key]) continue;
  const id = crypto.randomUUID();
  must(
    await db.from("products").insert({
      id,
      seller_id: ids[key],
      category_id: category(cat),
      title,
      price,
      condition,
      sizes,
      status: status ?? "active",
      created_at: new Date(Date.now() - n * 3600000).toISOString(),
    }),
  );
  must(
    await db.from("product_images").insert(
      [0, 1, 2, 3].map((position) => ({
        product_id: id,
        position,
        storage_key: `${ids[key]}/${id}/demo-${position}.webp`,
      })),
    ),
  );
  if (reviews.length)
    must(
      await db.from("reviews").insert(
        reviews.map(([author_name, rating, comment]) => ({
          seller_id: ids[key],
          product_id: id,
          author_name,
          rating,
          comment,
        })),
      ),
    );
}
console.log(made ? `${made} boutiques fictives créées.` : "Les boutiques fictives sont déjà là.");
