import { createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import sharp from "sharp";

process.loadEnvFile(".env.local");
const APP = process.env.APP_URL ?? "http://localhost:3000";
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL_)) throw new Error("Tests réservés à une pile locale");
const MAIL = process.env.MAIL_URL ?? "http://127.0.0.1:54324";
const DB = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const sql = (q) => execFileSync("psql", [DB, "-tAXq", "-c", q], { encoding: "utf8" }).trim();
const LOG = process.env.APP_LOG ?? ".next/e2e.log"; // journal de Next.js : le code « envoyé » y est affiché en local
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const client = () => createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, opts);
const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY, opts);

let failed = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${ok ? "" : ` ${detail}`}`);
  if (!ok) failed++;
}
async function api(path, { token, json, form, method = "POST", headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (json) h["content-type"] = "application/json";
  const res = await fetch(APP + path, { method, headers: h, body: json ? JSON.stringify(json) : form });
  const type = res.headers.get("content-type") ?? "";
  const body = type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, body, res };
}
const expect = (label, r, status) =>
  check(label, r.status === status, `${r.status} ${Buffer.isBuffer(r.body) ? "" : JSON.stringify(r.body)}`);

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const hmac = (kind, value) =>
  createHmac("sha256", Buffer.from(process.env.GAPIN_HMAC_KEY, "base64")).update(`${kind}:${value}`).digest("hex");
const digits = (phone) => phone.replace(/\D/g, "");
function sentCodes(phone) {
  return [...readFileSync(LOG, "utf8").matchAll(/\[envoi simulé, base locale\] (\w+) (\S+) code (\d{6})/g)]
    .filter((m) => m[2] === phone)
    .map((m) => ({ channel: m[1], code: m[3] }));
}

const decode = (v) =>
  v
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
/** Texte lisible d'une page, scripts retirés. */
const text = (html) =>
  decode(
    html
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, "")
      .replace(/<!--.*?-->/g, "")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ");
const ACTIONS = Object.fromEntries(
  Object.entries(JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node).map(
    ([id, a]) => [a.exportedName, id],
  ),
);

/** Navigateur minimal : envoie les vrais formulaires du site, avec leurs champs cachés. */
function browser(jar = new Map([["gapin_pays", "GA"]])) {
  let last = "";
  const cookie = () => [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  function keep(res) {
    for (const c of res.headers.getSetCookie()) {
      const [, name, value] = c.match(/^([^=]+)=([^;]*)/);
      if (/max-age=0|1970/i.test(c)) jar.delete(name);
      else jar.set(name, value);
    }
  }
  async function get(path) {
    const res = await fetch(APP + path, { headers: { cookie: cookie() }, redirect: "manual" });
    keep(res);
    last = await res.text();
    return { status: res.status, html: last, text: text(last), location: res.headers.get("location") };
  }
  /** Envoie le formulaire affiché en dernier qui contient `marker`. */
  async function submit(path, marker, fields) {
    const form = last.split("<form").find((f) => f.split("</form>")[0].includes(marker));
    if (!form) return { status: 0, alert: "formulaire absent", text: text(last) };
    const body = new FormData();
    for (const [tag] of form.split("</form>")[0].matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
      const attr = (n) => decode((tag.match(new RegExp(`${n}="([^"]*)"`)) ?? [])[1] ?? "");
      body.set(attr("name"), attr("value"));
    }
    for (const [k, v] of Object.entries(fields)) body.set(k, v);
    const res = await fetch(APP + path, {
      method: "POST",
      headers: { cookie: cookie(), origin: APP },
      body,
      redirect: "manual",
    });
    keep(res);
    last = await res.text();
    const alert = decode([...last.matchAll(/role="alert"[^>]*>([^<]+)/g)].map((m) => m[1]).join(" "));
    return { status: res.status, location: res.headers.get("location"), alert, html: last, text: text(last) };
  }
  /** Appelle une action du site comme le fait la page (bouton favori, contacter…). */
  async function act(name, args, { origin = APP } = {}) {
    let body = JSON.stringify(args);
    if (args.some((x) => x instanceof FormData)) {
      body = new FormData();
      args.forEach((x, i) => x instanceof FormData && x.forEach((v, k) => body.append(`_${i + 1}_${k}`, v)));
      body.append("0", JSON.stringify(args.map((x, i) => (x instanceof FormData ? `$K${i + 1}` : x))));
    }
    const res = await fetch(`${APP}/mon-espace`, {
      method: "POST",
      headers: {
        cookie: cookie(),
        origin,
        "next-action": ACTIONS[name],
        accept: "text/x-component",
        ...(typeof body === "string" ? { "content-type": "text/plain;charset=UTF-8" } : {}),
      },
      body,
      redirect: "manual",
    });
    keep(res);
    const reply = await res.text();
    return { status: res.status, reply, value: JSON.parse((reply.match(/^1:(\{.*\})$/m) ?? [])[1] ?? "null") };
  }
  return { jar, get, submit, act };
}

/** Connexion d'une application : demande passée par le serveur, code reçu par le hook d'envoi. */
async function phoneLogin(phone) {
  await admin.rpc("begin_code", { p_target: hmac("phone", digits(phone)), p_ip: null, p_channel: "sms" });
  const sent = await admin.auth.signInWithOtp({ phone });
  if (sent.error) throw sent.error;
  await pause(300);
  const c = client();
  const { data, error } = await c.auth.verifyOtp({ phone, token: sentCodes(phone).at(-1).code, type: "sms" });
  if (error) throw error;
  return data.session;
}

function totp(secret) {
  const bits = [...secret.replace(/=+$/, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(counter).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, "0");
}

async function staff() {
  const email = `mod-${randomBytes(4).toString("hex")}@gapin.test`;
  const password = `Aa1${randomBytes(16).toString("hex")}`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const { id } = created.data.user;
  const first_admin = await admin.rpc("create_first_admin", { p_user: id, p_name: "Admin Test" });
  if (first_admin.error) {
    // Un super admin existe déjà (tests relancés) : celui-ci s'ajoute directement en base
    sql(`insert into private.staff (user_id, role_id, full_name, status)
         select '${id}', id, 'Admin Test', 'active' from private.roles where is_locked`);
  }
  const c = client();
  const first = await c.auth.signInWithPassword({ email, password });
  const aal1 = first.data.session.access_token;
  const factor = await c.auth.mfa.enroll({ factorType: "totp" });
  const verified = await c.auth.mfa.challengeAndVerify({
    factorId: factor.data.id,
    code: totp(factor.data.totp.secret),
  });
  if (verified.error) throw verified.error;
  // Première page du back-office : elle accepte l'invitation
  const context = await c.rpc("staff_context");
  check("première connexion au back-office", context.data?.state === "ok", JSON.stringify(context));
  return { email, password, secret: factor.data.totp.secret, aal1, aal2: verified.data.access_token };
}

// --- Connexion par les vrais formulaires -----------------------------------------------------
const run = String(Date.now()).slice(-5);
const P = (n) => `+24107${n}${run}`; // numéros fictifs, base locale seulement
const site = browser(new Map());
let page = await site.get("/");
check("première visite : langue et pays", page.location?.endsWith("/bienvenue"), page.location);
page = await site.get("/bienvenue");
check("les pays viennent de la base", page.text.includes("Gabon") && page.text.includes("Cameroun"));
page = await site.submit("/bienvenue", 'name="language"', { country: "GA" });
check(
  "pays choisi, retour à l'accueil",
  page.location === "/" && site.jar.get("gapin_pays") === "GA",
  `${page.status} ${page.location} ${page.alert} ${site.jar.get("gapin_pays")}`,
);
await site.get("/connexion");
const ask = (channel, contact) => site.submit("/connexion", 'name="contact"', { intent: "send", channel, contact });
page = await ask("whatsapp", "123");
check("numéro incorrect refusé", page.alert.includes("numéro complet"), page.alert);
page = await ask("whatsapp", "+33612345678");
check("numéro d'un pays fermé refusé", page.alert.includes("numéro complet"), page.alert);
page = await ask("email", "pas-un-mail");
check("e-mail incorrect refusé", page.alert.length > 5 && page.html.includes('name="contact"'), page.alert);
page = await ask("whatsapp", P(9));
check("demande de code acceptée", page.html.includes('name="code"'), `${page.status} ${page.alert}`);
await pause(300);
check("code parti par WhatsApp", sentCodes(P(9)).at(-1)?.channel === "whatsapp");
const raw_cookie = site.jar.get("gapin_otp");
check("numéro illisible dans le cookie", !!raw_cookie && !decodeURIComponent(raw_cookie).includes("2410"));
const sendForm = (fields) => site.submit("/connexion", 'name="code"', fields);
page = await sendForm({ intent: "verify", code: "000000" });
check("code faux refusé", page.alert.includes("faux"), page.alert);
page = await sendForm({ intent: "sms" });
check("second code trop tôt refusé", page.alert.includes("30 secondes"), page.alert);
page = await site.get("/connexion");
check("page rechargée : le code reste demandé", page.html.includes('name="code"'));
page = await sendForm({ intent: "verify", code: sentCodes(P(9)).at(-1).code });
check("bon code : création du profil", page.html.includes('name="firstName"'), `${page.status} ${page.alert}`);
const signUp = (fields) =>
  site.submit("/connexion", 'name="firstName"', { intent: "profile", firstName: "Ana", ...fields });
page = await signUp({});
check("profil refusé sans accepter les conditions", page.alert.includes("acceptez"), page.alert);
page = await signUp({ terms: "on", termsVersion: "v0" });
check("ancienne version des conditions refusée", page.alert.includes("changé"), page.alert);
page = await site.get("/connexion");
page = await signUp({ terms: "on" });
check("profil créé", page.text.includes("Ana") && !page.alert, `${page.status} ${page.alert}`);
check("Mon espace affiché", (await site.get("/mon-espace")).text.includes("Ana"));

const mail = `essai-${run}@gapin.test`;
const byMail = browser();
await byMail.get("/connexion");
page = await byMail.submit("/connexion", 'name="contact"', { intent: "send", channel: "email", contact: mail });
check("demande par e-mail acceptée", page.html.includes('name="code"'), `${page.status} ${page.alert}`);
await pause(500);
const inbox = await (await fetch(`${MAIL}/api/v1/search?query=to:${mail}`)).json();
const message = await (await fetch(`${MAIL}/api/v1/message/${inbox.messages[0].ID}`)).json();
const mailCode = message.HTML.match(/\b\d{6}\b/)[0];
check("e-mail en français", message.Subject === "Votre code Gapin");
page = await byMail.submit("/connexion", 'name="code"', { intent: "verify", code: mailCode });
check("connexion par e-mail", page.html.includes('name="firstName"'), `${page.status} ${page.alert}`);

// --- Un compte ouvert par e-mail ajoute son numéro --------------------------------------------
page = await byMail.submit("/connexion", 'name="firstName"', { intent: "profile", firstName: "Mail", terms: "on" });
check("profil du compte e-mail créé", !page.alert, page.alert);
const settings = "/mon-espace?rubrique=reglages";
page = await byMail.get(settings);
check("Mon espace propose d'ajouter un numéro", page.html.includes('name="contact"'), page.text.slice(0, 200));
const give = (contact) => byMail.submit(settings, 'name="contact"', { intent: "send", channel: "sms", contact });
page = await give("123");
check("numéro incorrect refusé à l'ajout", page.alert.includes("numéro complet"), page.alert);
await byMail.get(settings);
page = await give(P(9));
check("numéro d'un autre compte refusé", page.alert.includes("déjà lié"), page.alert);
await byMail.get(settings);
page = await give(P(5));
check("ajout : code demandé", page.html.includes('name="code"'), `${page.status} ${page.alert}`);
await pause(300);
const confirm = (code) => byMail.submit(settings, 'name="code"', { intent: "verify", code });
page = await confirm("000000");
check("ajout : code faux refusé", page.alert.includes("faux"), page.alert);
await byMail.get(settings);
page = await confirm(sentCodes(P(5)).at(-1)?.code ?? "");
check("numéro ajouté au compte", !page.alert, `${page.status} ${page.alert}`);
page = await byMail.get(settings);
check(
  "Mon espace montre le numéro, sans formulaire",
  page.text.includes(P(5)) && !page.html.includes('name="contact"'),
  page.text.slice(0, 300),
);
check(
  "la base a le numéro vérifié",
  sql(`select phone_confirmed_at is not null from auth.users where email = '${mail}'`) === "t",
);

// --- Attaques de l'audit : toutes doivent échouer maintenant ------------------------------------
const forged = browser();
forged.jar.set("gapin_otp", encodeURIComponent("+33612345678"));
const forgedPage = await forged.get("/connexion");
check("cookie fabriqué refusé", !forgedPage.html.includes("+33612345678") && !forgedPage.html.includes('name="code"'));
const direct = await client().auth.signInWithOtp({ phone: P(8) });
check(
  "code demandé à Supabase sans notre serveur : aucun envoi",
  !!direct.error && !sentCodes(P(8)).length,
  direct.error?.message,
);
const abroad = "+33612345678";
await admin.rpc("begin_code", { p_target: hmac("phone", digits(abroad)), p_ip: null, p_channel: "sms" });
const foreign = await admin.auth.signInWithOtp({ phone: abroad });
check("aucun message vers un pays fermé", !!foreign.error && !sentCodes(abroad).length);
const hookUrl = "/api/hooks/send-sms";
const hookBody = { user: { phone: digits(P(7)) }, sms: { otp: "123456" } };
expect("hook d'envoi sans signature refusé", await api(hookUrl, { json: hookBody }), 401);
const weak = client();
await weak.auth.signUp({ email: `mdp-${run}@gapin.test`, password: "Motdepasse123456" });
sql(`update auth.users set email_confirmed_at = now() where email = 'mdp-${run}@gapin.test'`);
const byPassword = await weak.auth.signInWithPassword({ email: `mdp-${run}@gapin.test`, password: "Motdepasse123456" });
check("mot de passe refusé à un client", !byPassword.data.session, "session ouverte");
const tries = [];
for (let i = 0; i < 9; i++)
  tries.push((await admin.rpc("begin_verify", { p_target: hmac("phone", digits(P(6))), p_ip: null })).data);
check("9e essai de code bloqué", tries.filter(Boolean).length === 8 && tries[8] === false);

const vendor = await phoneLogin(P(1));
const buyer = await phoneLogin(P(2));
const V = vendor.access_token;
const C = buyer.access_token;
const shop = { name: "Chez Test", country: "GA", whatsapp: P(1), sellerRules: "brouillon" };

expect("sans profil : refusé", await api("/api/shops", { token: V, json: shop }), 403);
for (const [token, id] of [
  [V, vendor.user.id],
  [C, buyer.user.id],
]) {
  const as = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    ...opts,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { error } = await as
    .from("profiles")
    .insert({ id, country_code: "GA", first_name: "Test", terms_version: "brouillon" });
  if (error) throw error;
}
const asVendor = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  ...opts,
  global: { headers: { Authorization: `Bearer ${V}` } },
});
const bypass = await asVendor.rpc("create_my_shop", {
  p_user: vendor.user.id,
  p_id: vendor.user.id,
  p_name: "Sans serveur",
  p_country: "GA",
  p_market: null,
  p_stall: null,
  p_whatsapp: "\\x00",
  p_whatsapp_hmac: "\\x00",
  p_category: null,
});
check("boutique créée sans passer par le serveur : refusé", bypass.error?.code === "42501", bypass.error?.message);
expect("anonyme refusé", await api("/api/shops", { json: shop }), 403);
expect("jeton falsifié refusé", await api("/api/shops", { token: "x.y.z", json: shop }), 401);
expect("champ inconnu refusé", await api("/api/shops", { token: V, json: { ...shop, status: "verified" } }), 400);
const created = await api("/api/shops", { token: V, json: shop });
expect("création de boutique", created, 201);
const exported = await api("/api/moi/export", { token: V, method: "GET" });
check(
  "export : la boutique avec son numéro",
  exported.body.boutique?.whatsapp === P(1),
  JSON.stringify(exported.body.boutique),
);
const id = created.body.id;
const taken = await api("/api/shops", { token: C, json: { ...shop, name: "Copie" } });
check(
  "même WhatsApp pour une autre boutique refusé",
  taken.status === 409 && taken.body.error === "whatsapp_taken",
  JSON.stringify(taken.body),
);
expect(
  "pays pas encore ouvert refusé",
  await api("/api/shops", { token: C, json: { ...shop, country: "CM", whatsapp: P(4) } }),
  400,
);
expect("deuxième boutique refusée", await api("/api/shops", { token: V, json: shop }), 409);
check(
  "numéro illisible en base",
  !sql(`select encode(whatsapp_enc,'escape') from private.seller_private where seller_id='${id}'`).includes(
    digits(P(1)),
  ),
);
expect("contact impossible avant validation", await api("/api/contact", { token: C, json: { sellerId: id } }), 404);

const photo = await sharp({ create: { width: 800, height: 500, channels: 3, background: "#1fa85a" } })
  .withExif({ IFD0: { Copyright: "GPS-SECRET" } })
  .jpeg()
  .toBuffer();
function identity(extra = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ idType: "cni", idNumber: `GA-${run} 456`, consent: "brouillon", ...extra }))
    form.set(k, v);
  for (const side of ["front", "back", "selfie"]) form.set(side, new Blob([photo], { type: "image/jpeg" }), "p.jpg");
  return form;
}
const fake = identity();
fake.set("front", new Blob(["<svg/>"], { type: "image/jpeg" }), "p.jpg");
expect("faux fichier image refusé", await api("/api/shops/me/identity", { token: V, form: fake }), 415);
expect("client sans boutique refusé", await api("/api/shops/me/identity", { token: C, form: identity() }), 404);
const big = identity();
big.set("front", new Blob([Buffer.alloc(4_500_000)]), "p.jpg");
expect("envoi trop lourd refusé", await api("/api/shops/me/identity", { token: V, form: big }), 413);
expect(
  "pièce sans accord refusée",
  await api("/api/shops/me/identity", { token: V, form: identity({ consent: "" }) }),
  400,
);
expect(
  "accord périmé refusé",
  await api("/api/shops/me/identity", { token: V, form: identity({ consent: "vieille" }) }),
  409,
);
expect("envoi de la pièce", await api("/api/shops/me/identity", { token: V, form: identity() }), 201);
expect("second envoi refusé", await api("/api/shops/me/identity", { token: V, form: identity() }), 409);
const files = async () => (await admin.storage.from("identities").list(id)).data.map((f) => f.name);
check("3 fichiers seulement, aucun orphelin", (await files()).length === 3, String((await files()).length));
const raw = await admin.storage.from("identities").download(`${id}/${(await files())[0]}`);
const stored = Buffer.from(await raw.data.arrayBuffer());
check("fichier stocké chiffré", stored[0] === 1 && !stored.includes("JFIF") && !stored.includes("GPS-SECRET"));

const mod = await staff();
const meta = `/api/admin/identities/${id}`;
expect("vendeur ne lit pas les pièces", await api(meta, { token: V, method: "GET" }), 403);
expect("modérateur sans double authentification refusé", await api(meta, { token: mod.aal1, method: "GET" }), 403);
const opened = await api(meta, { token: mod.aal2, method: "GET" });
expect("modérateur ouvre la fiche", opened, 200);
check("numéro de pièce déchiffré", opened.body.number === `GA-${run} 456`);
const image = await api(`${meta}/front`, { token: mod.aal2, method: "GET" });
expect("image déchiffrée", image, 200);
check(
  "image valide, sans métadonnées, sans cache",
  (await sharp(image.body).metadata()).exif === undefined && image.res.headers.get("cache-control") === "no-store",
);
expect("identifiant invalide", await api("/api/admin/identities/abc", { token: mod.aal2, method: "GET" }), 400);
const decide = `/api/admin/sellers/${id}/decision`;
expect("vendeur ne se valide pas", await api(decide, { token: V, json: { decision: "approved" } }), 403);

// --- Back-office : les vrais écrans --------------------------------------------------------------
const desk = browser(new Map());
const anonymous = await fetch(`${APP}/equipe`);
const policy = anonymous.headers.get("content-security-policy") ?? "";
check(
  "back-office : règle stricte à jeton, sans cache",
  /script-src [^;]*'nonce-/.test(policy) &&
    !/script-src [^;]*unsafe-inline/.test(policy) &&
    anonymous.headers.get("cache-control") === "no-store",
  policy,
);
check("file fermée aux anonymes", !(await anonymous.text()).includes("Boutiques à vérifier"));
check("image refusée sans session d'équipe", (await fetch(`${APP}/equipe/pieces/${id}/front`)).status >= 400);
await desk.get("/equipe/connexion");
const signIn = (email, password) =>
  desk.submit("/equipe/connexion", 'name="password"', { intent: "password", email, password });
page = await signIn(mod.email, "pas-le-bon-mot-de-passe");
check("équipe : mauvais mot de passe refusé", page.alert.includes("Connexion refusée"), page.alert);
const outsider = { email: `intrus-${run}@gapin.test`, password: `Aa1${randomBytes(16).toString("hex")}` };
await admin.auth.admin.createUser({ ...outsider, email_confirm: true });
page = await signIn(outsider.email, outsider.password);
check("équipe : un compte non membre est refusé", page.alert.includes("Connexion refusée"), page.alert);
page = await signIn(mod.email, mod.password);
check("équipe : le code est demandé", page.text.includes("Code à 6 chiffres"), page.alert);
page = await desk.get("/equipe");
check("mot de passe seul : file fermée", !page.text.includes("Chez Ta"), page.text.slice(0, 200));
await desk.get("/equipe/connexion");
await signIn(mod.email, mod.password);
page = await desk.submit("/equipe/connexion", 'name="factorId"', { intent: "verify", code: totp(mod.secret) });
check("équipe : connexion avec le code", page.location?.endsWith("/equipe"), `${page.status} ${page.alert}`);
page = await desk.get("/equipe");
check("la boutique est dans la file", page.text.includes("Boutiques à vérifier") && page.html.includes(id));
const sheet = `/equipe/boutiques/${id}`;
const views = () =>
  Number(sql(`select count(*) from private.audit_logs where entity_id='${id}' and action='identity.view'`));
const before = views();
page = await desk.get(sheet);
check("fiche sans pièce : rien n'est déchiffré", !page.text.includes(`GA-${run}`) && views() === before);
check("pas de validation sans la pièce", !page.html.includes('value="approved"'));
page = await desk.get(`${sheet}?piece=1`);
check("pièce affichée, consultation tracée", page.text.includes(`GA-${run} 456`) && views() > before);
const shown = await fetch(`${APP}/equipe/pieces/${id}/selfie`, {
  headers: { cookie: [...desk.jar].map(([n, v]) => `${n}=${v}`).join("; ") },
});
check("image servie à l'équipe", shown.status === 200 && shown.headers.get("content-type") === "image/jpeg");
const choose = (fields) => desk.submit(`${sheet}?piece=1`, 'name="seen"', fields);
page = await choose({ decision: "approved" });
check("validation sans comparaison refusée", page.alert.includes("Cochez"), page.alert);
await desk.get(`${sheet}?piece=1`);
page = await choose({ decision: "rejected", reason: "" });
check("refus sans motif refusé", page.alert.includes("motif"), page.alert);
await desk.get(`${sheet}?piece=1`);
sql(`update public.sellers set updated_at = now() where id='${id}'`); // le vendeur a changé quelque chose
page = await choose({ decision: "approved", compared: "on" });
check("boutique modifiée pendant l'examen : rien n'est validé", page.alert.includes("a changé"), page.alert);
await desk.get(`${sheet}?piece=1`);
page = await choose({ decision: "approved", compared: "on" });
check(
  "validation depuis le back-office",
  sql(`select status from public.sellers where id='${id}'`) === "verified",
  `${page.status} ${page.alert}`,
);

// --- Modération : sanctions et signalements --------------------------------------------------------
const status = () => sql(`select status from public.sellers where id='${id}'`);
const punish = async (fields) => {
  await desk.get(sheet);
  return desk.submit(sheet, 'name="seller"', fields);
};
page = await punish({ decision: "suspended", reason: "" });
check("suspendre sans motif refusé", page.alert.includes("motif") && status() === "verified", page.alert);
page = await punish({ decision: "banned", reason: "Arnaque" });
check("bannir sans confirmation refusé", page.alert.includes("confirmation") && status() === "verified", page.alert);
page = await punish({ decision: "suspended", reason: "Contrôle en cours" });
check("boutique suspendue depuis le back-office", status() === "suspended", page.alert);
page = await punish({ decision: "restored", reason: "Contrôle terminé" });
check("boutique rétablie", status() === "verified", page.alert);
page = await desk.get(`/equipe?q=Chez`);
check("recherche d'une boutique par son nom", page.html.includes(id));

const category = sql("select id from public.categories order by position limit 1");
const flagged = sql(
  `insert into public.products (seller_id, category_id, title) values ('${id}', '${category}', 'Sac signalé ${run}') returning id`,
);
const report = (type, target, offset = 0) =>
  sql(`insert into public.reports (reporter_id, target_type, target_id, reason_id, comment, country_code, created_at)
    select p.id, '${type}', '${target}', (select id from public.report_reasons order by severity desc limit 1), 'Essai ${run}', 'GA',
      now() + interval '${offset} minutes' from public.profiles p order by p.id limit 1`);
report("product", flagged);
page = await desk.get("/equipe/signalements");
check("le signalement est dans la file", page.text.includes(`Sac signalé ${run}`), page.text.slice(0, 200));
const settle = (target, fields) => desk.submit("/equipe/signalements", `value="${target}"`, fields);
page = await settle(flagged, { decision: "remove", reason: "Contrefaçon" });
check(
  "produit retiré et signalement classé",
  sql(`select status from public.products where id='${flagged}'`) === "removed" &&
    sql(`select status from public.reports where target_id='${flagged}'`) === "closed",
  page.alert,
);
report("seller", id, 10); // arrivé après l'affichage de la page : il doit rester
page = await desk.get("/equipe/signalements");
sql(`update public.reports set created_at = now() + interval '20 minutes' where target_id='${id}'`);
page = await settle(id, { decision: "dismiss", reason: "Rien à signaler" });
check(
  "un signalement arrivé entre-temps n'est pas classé sans avoir été vu",
  sql(`select status from public.reports where target_id='${id}'`) === "open",
  page.alert,
);
await desk.get("/equipe/signalements");
await settle(id, { decision: "dismiss", reason: "Rien à signaler" });
check("classé sans suite", sql(`select status from public.reports where target_id='${id}'`) === "closed");
sql(
  `delete from public.reports where target_id in ('${id}', '${flagged}'); delete from public.products where id='${flagged}'`,
);

// --- Équipe : invitation, second appareil, accès de secours ----------------------------------------
const linkOf = (p) => p.html.match(/#((?:invite|recovery)\.[A-Za-z0-9_-]+)/)?.[1];
const secretOf = (p) => p.html.match(/<code[^>]*>([A-Z2-7]{16,})<\/code>/)?.[1];
const role = sql(`select id from private.roles where name='Modérateur'`);
const nadia = `equipe-${run}@gapin.test`;
await desk.get("/equipe/membres");
const invite = () =>
  desk.submit("/equipe/membres", 'name="email"', { name: "Nadia", email: nadia, role, countries: "GA" });
page = await invite();
const invitationLink = linkOf(page);
check("invitation : lien affiché une fois", !!invitationLink, page.alert);
await desk.get("/equipe/membres");
page = await invite();
check("adresse déjà invitée refusée", page.alert.includes("déjà un compte"), page.alert);

const her = browser(new Map());
const choose2 = async (link, password, confirm = password) => {
  await her.get("/equipe/invitation");
  return her.submit("/equipe/invitation", 'name="link"', { link, password, confirm });
};
const first = `Nadia-${randomBytes(12).toString("hex")}`;
page = await choose2(invitationLink, "court");
check("mot de passe trop court refusé, lien intact", page.alert.includes("12"), page.alert);
page = await choose2(invitationLink, first);
check("mot de passe choisi", page.location?.includes("/equipe/connexion"), `${page.status} ${page.alert}`);
page = await choose2(invitationLink, first);
check("le lien ne sert qu'une fois", page.alert.includes("plus valable"), page.alert);

async function join(who, email, password) {
  await who.get("/equipe/connexion");
  const step = await who.submit("/equipe/connexion", 'name="password"', { intent: "password", email, password });
  const secret = secretOf(step);
  if (!secret) return { secret, step };
  const done = await who.submit("/equipe/connexion", 'name="factorId"', { intent: "verify", code: totp(secret) });
  return { secret, step, done };
}
/** Connexion complète d'un membre qui a déjà son appareil. */
async function join2(who, email, password, secret) {
  await who.get("/equipe/connexion");
  await who.submit("/equipe/connexion", 'name="password"', { intent: "password", email, password });
  return who.submit("/equipe/connexion", 'name="factorId"', { intent: "verify", code: totp(secret) });
}
let joined = await join(her, nadia, first);
check(
  "nouveau membre : double authentification activée",
  joined.done?.location?.endsWith("/equipe"),
  joined.step.alert,
);
page = await her.get("/equipe/membres");
check("modérateur : pas d'accès aux membres", !page.text.includes(nadia));

// --- Rôles, statistiques, réglages ----------------------------------------------------------------
for (const [path, secretText] of [
  ["/equipe/roles", "Nouveau rôle"],
  ["/equipe/reglages", "Comptes d’essai"],
]) {
  check(`modérateur : ${path} fermé`, !(await her.get(path)).text.includes(secretText));
  check(`super admin : ${path} ouvert`, (await desk.get(path)).text.includes(secretText));
}
check(
  "modérateur sans droit : statistiques fermées",
  !(await her.get("/equipe/statistiques")).text.includes("Clients inscrits"),
);
const roleName = `Support ${run}`;
const newRole = async (name) => {
  await desk.get("/equipe/roles");
  return desk.submit("/equipe/roles", 'name="role" value=""', { intent: "save", name, permissions: "stats" });
};
page = await newRole(roleName);
const roleId = sql(`select id from private.roles where name='${roleName}'`);
check(
  "rôle créé avec son droit",
  sql(`select permission from private.role_permissions where role_id='${roleId}'`) === "stats",
  page.alert,
);
page = await newRole(roleName);
check("nom de rôle en double refusé", page.alert.includes("déjà ce nom"), page.alert);
const onRole = async (rid, fields) => {
  await desk.get("/equipe/roles");
  return desk.submit("/equipe/roles", `value="${rid}"`, fields);
};
const usedRole = sql(`select id from private.roles where name='Modérateur'`);
page = await onRole(usedRole, { intent: "delete", name: "Modérateur", confirmed: "on" });
check("rôle utilisé : suppression refusée", page.alert.includes("encore ce rôle"), page.alert);
page = await onRole(roleId, { intent: "delete", name: roleName });
check("suppression sans confirmation refusée", page.alert.includes("Cochez"), page.alert);
await onRole(roleId, { intent: "delete", name: roleName, confirmed: "on" });
check("rôle supprimé", sql(`select count(*) from private.roles where id='${roleId}'`) === "0");

page = await desk.get("/equipe/statistiques?jours=7");
check(
  "statistiques affichées",
  page.text.includes("Clients inscrits") && page.text.includes("Contacts par jour"),
  page.text.slice(0, 200),
);
page = await desk.get("/equipe/statistiques?jours=9999&pays=zz%27");
check("filtres piégés sans effet", page.text.includes("Clients inscrits"));

const setting = async (key, fields) => {
  await desk.get("/equipe/reglages");
  return desk.submit("/equipe/reglages", `value="${key}"`, fields);
};
const purgeDays = () => sql("select value from private.platform_settings where key='identity_purge_days'");
const keptDays = purgeDays();
page = await setting("identity_purge_days", { value: "45" });
check("réglage sans confirmation refusé", page.alert.includes("Cochez") && purgeDays() === keptDays, page.alert);
page = await setting("identity_purge_days", { value: "9999", confirmed: "on" });
check("réglage hors limites refusé", page.alert.includes("refusée") && purgeDays() === keptDays, page.alert);
page = await setting("identity_purge_days", { value: "45", confirmed: "on" });
check("réglage appliqué", purgeDays() === "45", page.alert);
await setting("identity_purge_days", { value: keptDays, confirmed: "on" });
page = await setting("test_accounts", { value: "pas-une-adresse", confirmed: "on" });
check("compte d’essai mal écrit refusé", page.alert.includes("refusée"), page.alert);
check("réglages au journal", Number(sql("select count(*) from private.audit_logs where action='setting.update'")) >= 2);

await her.get("/equipe/securite");
page = await her.submit("/equipe/securite", 'value="add"', { intent: "add", name: "Tablette" });
const second = secretOf(page);
check("second appareil : code à scanner", !!second, page.alert);
page = await her.submit("/equipe/securite", 'value="confirm"', { intent: "confirm", code: totp(second) });
page = await her.get("/equipe/securite");
check("deux appareils enregistrés", page.text.includes("Tablette") && page.text.includes("Premier appareil"));
const again = browser(new Map());
await again.get("/equipe/connexion");
await again.submit("/equipe/connexion", 'name="password"', { intent: "password", email: nadia, password: first });
page = await again.submit("/equipe/connexion", 'name="factorId"', { intent: "verify", code: totp(second) });
check("connexion avec le second appareil", page.location?.endsWith("/equipe"), `${page.status} ${page.alert}`);

const herId = sql(`select id from auth.users where email='${nadia}'`);
const act2 = async (fields) => {
  await desk.get("/equipe/membres");
  return desk.submit("/equipe/membres", `value="${herId}"`, fields);
};
page = await act2({ intent: "reset" });
check("réinitialisation sans confirmation refusée", page.alert.includes("Je confirme"), page.alert);
page = await act2({ intent: "reset", confirmed: "on" });
const recovery = linkOf(page);
check("accès réinitialisé : nouveau lien", !!recovery, page.alert);
page = await again.get("/equipe");
check("ses sessions sont fermées", !page.text.includes("Nadia"));
page = await again.get("/equipe/connexion");
page = await again.submit("/equipe/connexion", 'name="password"', {
  intent: "password",
  email: nadia,
  password: first,
});
check("ancien mot de passe refusé", page.alert.includes("Connexion refusée"), page.alert);
const next = `Nadia-${randomBytes(12).toString("hex")}`;
await choose2(recovery, next);
joined = await join(browser(new Map()), nadia, next);
check("retour avec un nouveau téléphone", joined.done?.location?.endsWith("/equipe"), joined.step.alert);
// --- Équipe : mot de passe oublié (code par e-mail puis code de l'application) ----------------------
const mailTo = async (to) => {
  for (let i = 0; i < 20; i++) {
    const found = await (await fetch(`${MAIL}/api/v1/search?query=to:${to}`)).json();
    if (found.messages?.length) {
      const m = await (await fetch(`${MAIL}/api/v1/message/${found.messages[0].ID}`)).json();
      return { subject: m.Subject, code: m.HTML.match(/\b\d{6}\b/)?.[0] };
    }
    await pause(250);
  }
  return {};
};
const other6 = (c) => String((Number(c) + 1) % 1e6).padStart(6, "0");
const open = browser(new Map());
await join2(open, nadia, next, joined.secret);
const lost = browser(new Map());
const forgot = (fields) => lost.submit("/equipe/mot-de-passe", 'name="intent"', fields);
page = await lost.get("/equipe/connexion");
check("lien « mot de passe oublié » sur la connexion", page.html.includes("/equipe/mot-de-passe"));
await lost.get("/equipe/mot-de-passe");
page = await forgot({ intent: "send", email: `personne-${run}@gapin.test` });
const unknown = page.text.includes("un code à 6 chiffres vient de partir");
await lost.get("/equipe/mot-de-passe");
page = await forgot({ intent: "send", email: nadia });
check(
  "même réponse que l'adresse existe ou non",
  unknown && page.text.includes("un code à 6 chiffres vient de partir"),
  page.alert,
);
const received = await mailTo(nadia);
check("code reçu par e-mail, en français", received.subject === "Mot de passe Gapin" && !!received.code);
page = await forgot({ intent: "code", code: other6(received.code) });
check("faux code e-mail refusé", page.alert.includes("faux"), page.alert);
page = await forgot({ intent: "code", code: received.code });
check("code e-mail accepté : nouveau mot de passe demandé", page.html.includes('name="confirm"'), page.alert);
page = await browser(new Map(lost.jar)).get("/equipe");
check("le code e-mail seul n'ouvre pas le back-office", !page.text.includes("Nadia"));
const fresh = `Nadia-${randomBytes(12).toString("hex")}`;
const save = (code) => forgot({ intent: "save", password: fresh, confirm: fresh, code });
page = await save(other6(totp(joined.secret)));
check("sans le bon code de l'application : rien ne change", page.alert.includes("Code faux"), page.alert);
page = await save(totp(joined.secret));
check("mot de passe changé", page.location?.includes("pret=2"), `${page.status} ${page.alert}`);
page = await open.get("/equipe");
check("les autres sessions sont fermées", !page.text.includes("Nadia"));
const oldOne = browser(new Map());
await oldOne.get("/equipe/connexion");
page = await oldOne.submit("/equipe/connexion", 'name="password"', {
  intent: "password",
  email: nadia,
  password: next,
});
check("ancien mot de passe refusé après changement", page.alert.includes("Connexion refusée"), page.alert);
page = await join2(browser(new Map()), nadia, fresh, joined.secret);
check("connexion avec le nouveau mot de passe", page.location?.endsWith("/equipe"), page.alert);
check(
  "changement de mot de passe au journal",
  sql(`select count(*) from private.audit_logs where action='staff.password_reset' and actor_id='${herId}'`) === "1",
);
const stranger = browser(new Map());
const forgot3 = (fields) => stranger.submit("/equipe/mot-de-passe", 'name="intent"', fields);
await stranger.get("/equipe/mot-de-passe");
await forgot3({ intent: "send", email: outsider.email });
page = await forgot3({ intent: "code", code: (await mailTo(outsider.email)).code });
check("compte non membre : pas de changement", page.alert.includes("ne peut pas être récupéré"), page.alert);

// Sans passer par le site : l'API publique ne doit pas permettre de prendre un compte avec le seul e-mail
const thief = client();
await thief.auth.resetPasswordForEmail(mod.email);
const stolen = await thief.auth.verifyOtp({
  type: "recovery",
  email: mod.email,
  token: (await mailTo(mod.email)).code,
});
check("session de récupération obtenue", !stolen.error, stolen.error?.message);
const takeover = await thief.auth.updateUser({ password: `Voleur-${randomBytes(12).toString("hex")}` });
check("e-mail seul : mot de passe inchangeable", !!takeover.error, "mot de passe changé");
check("e-mail seul : pas de nouvel appareil", !!(await thief.auth.mfa.enroll({ factorType: "totp" })).error);
const devices = (await thief.auth.mfa.listFactors()).data?.totp ?? [];
check("e-mail seul : appareil non retirable", !!(await thief.auth.mfa.unenroll({ factorId: devices[0]?.id })).error);
check("e-mail seul : back-office fermé", (await thief.rpc("staff_context")).data?.state === "password_required");
page = await act2({ intent: "save", role, countries: "GA", status: "suspended" });
page = await join(browser(new Map()), nadia, fresh);
check("membre suspendu refusé", page.step.alert.includes("Connexion refusée"), page.step.alert);

await desk.get("/equipe/membres");
const gone = `annule-${run}@gapin.test`;
await desk.submit("/equipe/membres", 'name="email"', { name: "Paul", email: gone, role, countries: "GA" });
const goneId = sql(`select id from auth.users where email='${gone}'`);
await desk.get("/equipe/membres");
await desk.submit("/equipe/membres", `value="${goneId}"`, { intent: "cancel", confirmed: "on" });
check("invitation annulée", sql(`select count(*) from auth.users where email='${gone}'`) === "0");
check("journal d'accès écrit", Number(sql(`select count(*) from private.audit_logs where entity_id='${id}'`)) >= 3);

expect("valider deux fois refusé", await api(decide, { token: mod.aal2, json: { decision: "approved" } }), 409);

const contact = await api("/api/contact", { token: C, json: { sellerId: id } });
expect("contact du vendeur", contact, 200);
check("lien WhatsApp correct", contact.body.url?.startsWith(`https://wa.me/${digits(P(1))}?text=`), contact.body.url);

const jar = new Map();
const web = createServerClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (all) => all.forEach((c) => jar.set(c.name, c.value)),
  },
});
await web.auth.setSession(buyer);
await new Promise((r) => setTimeout(r, 200));
const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
const asWeb = (origin, extra = {}) =>
  api("/api/contact", { json: { sellerId: id }, headers: { cookie, origin, ...extra } });
expect("cookie + notre origine", await asWeb(APP), 200);
expect("cookie + autre origine refusé", await asWeb("https://evil.test"), 403);
expect("cookie + requête inter-sites refusée", await asWeb(APP, { "sec-fetch-site": "cross-site" }), 403);

// Nouveau numéro WhatsApp : la session ouverte ne suffit pas, un code est envoyé au compte
const renumber = (code) =>
  api("/api/shops/me", { token: V, method: "PATCH", json: { whatsapp: P(3), ...(code ? { code } : {}) } });
const shopNumber = () => sql(`select encode(whatsapp_hmac,'hex') from private.seller_private where seller_id='${id}'`);
const oldNumber = shopNumber();
sql(`update auth.users set confirmation_sent_at = now() - interval '2 minutes', recovery_sent_at = now() - interval '2 minutes'
     where id = '${vendor.user.id}'`);
const asked = await renumber();
check(
  "changement de numéro : code demandé",
  asked.status === 403 && asked.body.error === "code_required",
  JSON.stringify(asked.body),
);
await pause(300);
const wrong = await renumber("000000");
check("changement de numéro : code faux refusé", wrong.body.error === "code_refused" && shopNumber() === oldNumber);
expect("changement de numéro avec le code", await renumber(sentCodes(P(1)).at(-1)?.code), 200);
check("numéro changé", shopNumber() !== oldNumber);
expect("boutique retirée jusqu'à revérification", await api("/api/contact", { token: C, json: { sellerId: id } }), 404);

expect("bannissement", await api(decide, { token: mod.aal2, json: { decision: "banned", reason: "Arnaque" } }), 200);
expect("boutique bannie non validable", await api(decide, { token: mod.aal2, json: { decision: "approved" } }), 409);
const dead = await client().auth.refreshSession({ refresh_token: vendor.refresh_token });
check("compte banni : session non prolongée", !!dead.error);
const other = await api("/api/shops", { token: C, json: { ...shop, name: "Chez C", whatsapp: P(5) } });
expect("le client ouvre sa boutique", other, 201);
const reused = await api("/api/shops/me/identity", { token: C, form: identity({ idNumber: `ga/${run}.456` }) });
expect("pièce bannie, écrite autrement : refusée", reused, 403);

expect("purge sans secret", await api("/api/cron/purge", { method: "GET" }), 401);
sql(`update private.seller_identities set purge_after = current_date - 1 where seller_id='${id}'`);
const purge = await api("/api/cron/purge", { token: process.env.CRON_SECRET, method: "GET" });
expect("purge", purge, 200);
check(
  "invitations à noter lancées avec le ménage",
  typeof purge.body.review_invites === "number",
  JSON.stringify(purge.body),
);
check("fichiers supprimés", (await files()).length === 0 && purge.body.purged === 1, JSON.stringify(purge.body));

// --- Espace client : les pages et les boutons, comme un visiteur --------------------------------
const seller = await phoneLogin(P(0));
sql(`insert into public.profiles (id, first_name, country_code, terms_version)
     values ('${seller.user.id}', 'Vendeur', 'GA', 'brouillon')`);
const market = sql("select id from public.markets where slug = 'mont-bouet'");
const shopName = `Baskets Essai ${run}`;
const opened2 = await api("/api/shops", {
  token: seller.access_token,
  json: {
    name: shopName,
    country: "GA",
    marketId: market,
    stallLocation: "allée 4, étal 27",
    whatsapp: P(0),
    sellerRules: "brouillon",
  },
});
expect("boutique d'essai créée", opened2, 201);
const S = opened2.body.id;
sql(`update public.sellers set status = 'verified' where id = '${S}'`);
const title = `Basket essai ${run} <b>`;
const product = sql(`insert into public.products (seller_id, category_id, title, price, condition, sizes)
  select '${S}', id, '${title}', 25000, 'used_very_good', '{41,42}' from public.categories where slug = 'chaussures' returning id`);
const slug = sql(`select slug from public.sellers where id = '${S}'`);
// Photo du produit, déposée comme le fait le serveur
const key = `${S}/${product}/essai.webp`;
const pixels = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#0a7" } })
  .webp()
  .toBuffer();
const uploaded = await admin.storage.from("products").upload(key, pixels, { contentType: "image/webp" });
check("photo déposée", !uploaded.error, uploaded.error?.message);
sql(`insert into public.product_images (product_id, storage_key, position) values ('${product}', '${key}', 0)`);
const fetchPhoto = (who, path = `/photos/${key}`, headers = {}) =>
  fetch(APP + path, { headers: { cookie: who ? [...who.jar].map((c) => c.join("=")).join("; ") : "", ...headers } });
const fiche = `/p/${product}`;
const boutique = `/b/${slug}`;
check("adresse de boutique lisible", slug.startsWith(`baskets-essai-${run}-`), slug);

// Adresse et position : saisies par le vendeur, chiffrées, lisibles par l'équipe seulement
// Le code de l'application vient de partir : on fait comme si la minute d'attente était passée
sql(`update auth.users set confirmation_sent_at = now() - interval '2 minutes', recovery_sent_at = now() - interval '2 minutes'
     where id = '${seller.user.id}'`);
const sellerWeb = browser();
// Connexion ordinaire, sans rien choisir : le compte a une boutique, il arrive côté vendeur
await sellerWeb.get("/connexion");
await sellerWeb.submit("/connexion", 'name="contact"', {
  intent: "send",
  channel: "whatsapp",
  contact: P(0),
});
await pause(300);
const step = await sellerWeb.submit("/connexion", 'name="code"', {
  intent: "verify",
  code: sentCodes(P(0)).at(-1)?.code,
});
check(
  "vendeur connecté par le formulaire",
  !step.alert && [...sellerWeb.jar.keys()].some((k) => k.startsWith("sb-")),
  step.alert,
);
const address = `Derrière la pharmacie ${run}`;
const place = (position) => {
  const form = new FormData();
  form.set("address", address);
  form.set("position", position);
  return sellerWeb.act("saveLocation", [form]);
};
let saved = await place("999,999");
check("position incohérente refusée", !!saved.value?.error, saved.reply.slice(0, 300));
saved = await place("0.39012,9.45410");
check("emplacement enregistré", saved.value?.ok === true, saved.reply.slice(0, 300));
check(
  "emplacement chiffré dans la base",
  sql(`select position(convert_to('pharmacie','utf8') in address_enc) = 0 and octet_length(location_enc) > 20
       from private.seller_private where seller_id = '${S}'`) === "t",
);
page = await sellerWeb.get("/ma-boutique/profil");
check("le vendeur relit son adresse", page.text.includes(address) && page.html.includes("0.39012,9.45410"));
page = await desk.get(`/equipe/boutiques/${S}`);
check("équipe : emplacement masqué tant qu'il n'est pas demandé", !page.text.includes(address));
page = await desk.get(`/equipe/boutiques/${S}?lieu=1`);
check(
  "équipe : emplacement affiché et consultation tracée",
  page.text.includes(address) &&
    sql(`select count(*) from private.audit_logs where entity_id = '${S}' and action = 'location.view'`) !== "0",
  page.text.slice(0, 200),
);
check("adresse absente des pages publiques", !(await browser().get(boutique)).html.includes(address));

const guest = browser();
page = await guest.get(fiche);
check(
  "fiche : titre, prix, étal et vendeur",
  [title, "25 000 FCFA", "allée 4, étal 27", shopName].every((x) => page.text.replaceAll("\u00a0", " ").includes(x)),
);
check("titre piégé affiché comme du texte", !page.html.includes(`${run} <b>`));
const number = new RegExp(`${digits(P(0))}|${P(0).slice(4)}`);
check("numéro du vendeur absent de la page", !number.test(page.html));
page = await guest.get(boutique);
check("la fiche mène à la boutique publique", page.text.includes(shopName) && page.html.includes(fiche));
check("numéro du vendeur absent de la boutique", !number.test(page.html));
page = await guest.get(`/recherche?q=essai+${run}`);
check("recherche : le produit sort", page.html.includes(fiche));
page = await guest.get("/recherche?q=zzzzqqq");
check("recherche vide expliquée", page.text.includes("Aucun produit"));
page = await guest.get("/recherche?q=%27%22%3E%3Cscript%3Ealert(1)%3C/script%3E&marche=../x&tri=zz&categorie=%00");
check("recherche piégée sans effet", page.status === 200 && !page.html.includes("<script>alert(1)"));
page = await guest.get("/mon-espace");
check("Mon espace demande la connexion", /connexion/.test(page.location ?? page.html));
expect("export refusé sans connexion", await api("/api/moi/export", { method: "GET" }), 401);
let done = await guest.act("contactSeller", [S, product, "42"]);
check("contact refusé sans connexion", !!done.value?.error && !done.value.url, done.reply.slice(0, 200));
done = await guest.act("toggle", ["favorite", product, true]);
check("favori refusé sans connexion", !!done.value?.error, done.reply.slice(0, 200));

await pause(1100);
done = await site.act("contactSeller", [S, product, "42"]);
const wa = decodeURIComponent(done.value?.url ?? "").replaceAll("\u00a0", " ");
check(
  "contact : message des maquettes",
  wa.startsWith(
    `https://wa.me/${digits(P(0))}?text=Bonjour, je vous contacte depuis Gapin pour « ${title} » à 25 000 FCFA, pointure 42.`,
  ),
  wa || done.reply.slice(0, 300),
);
done = await site.act("contactSeller", [S, product, "99 <script>"]);
check("taille inventée ignorée", !!done.value?.url && !done.value.url.includes("script"));
done = await site.act("toggle", ["favorite", product, true]);
check("favori ajouté", done.value?.ok === true, done.reply.slice(0, 300));
done = await site.act("toggle", ["follow", S, true]);
check("vendeur suivi", done.value?.ok === true);
check(
  "favori et suivi depuis un autre site refusés",
  (await site.act("toggle", ["favorite", product, false], { origin: "https://evil.test" })).status >= 400,
);
page = await site.get("/mon-espace");
check("favori dans Mon espace", page.html.includes(fiche) && page.text.includes("Favoris (1)"));
page = await site.get("/mon-espace?rubrique=suivis");
check("vendeur suivi dans Mon espace", page.html.includes(boutique));
page = await site.get("/mon-espace?rubrique=contacts");
check("contact dans Mon espace, note le lendemain", page.text.includes(shopName) && page.text.includes("24 h après"));
const review = new FormData();
review.set("rating", "5");
review.set("comment", "Conforme");
done = await site.act("rate", [product, review]);
check("avis avant 24 h refusé", done.value?.error?.includes("24 h"), done.reply.slice(0, 300));
sql(`update public.contacts set created_at = created_at - interval '25 hours' where product_id = '${product}'`);
page = await site.get("/mon-espace?rubrique=contacts");
check("après 24 h, le bouton pour noter apparaît", page.text.includes("Noter ce produit"));
done = await site.act("rate", [product, review]);
check("avis publié", done.value?.ok === true, done.reply.slice(0, 300));
page = await site.get("/mon-espace?rubrique=avis");
check("avis dans Mon espace", page.text.includes("5 sur 5") && page.text.includes("Conforme"));
page = await sellerWeb.get("/ma-boutique/avis");
check("le vendeur voit l'avis", page.text.includes("Conforme"), page.text.slice(0, 200));
const reviewId = sql(`select id from public.reviews where product_id = '${product}'`);
const answer = new FormData();
answer.set("reply", `Merci ${run}`);
done = await site.act("replyReview", [reviewId, answer]);
check("un client ne répond pas à la place du vendeur", !!done.value?.error, done.reply.slice(0, 300));
done = await sellerWeb.act("replyReview", [reviewId, answer]);
check("réponse du vendeur publiée", done.value?.ok === true, done.reply.slice(0, 300));
done = await sellerWeb.act("replyReview", [reviewId, answer]);
check("seconde réponse refusée", !!done.value?.error, done.reply.slice(0, 300));
done = await sellerWeb.act("report", [
  "review",
  reviewId,
  (() => {
    const form = new FormData();
    form.set("reason", sql("select min(id) from public.report_reasons"));
    return form;
  })(),
]);
check("avis abusif signalé par le vendeur", done.value?.ok === true, done.reply.slice(0, 300));
page = await sellerWeb.get("/ma-boutique/notifications");
check("notification du nouvel avis", page.text.includes("Nouvel avis") && page.html.includes("/ma-boutique/avis"));
done = await sellerWeb.act("markNotificationsRead", []);
page = await sellerWeb.get("/ma-boutique/notifications");
check("notifications marquées comme lues", !page.text.includes("Nouveau ·"));
// Boutique non visible : aucun produit ne doit être annoncé « En ligne »
page = await sellerWeb.get("/ma-boutique/produits");
check("boutique vérifiée : produit annoncé en ligne", page.text.includes("En ligne"));
sql(`update public.sellers set status = 'draft' where id = '${S}'`);
page = await sellerWeb.get("/ma-boutique/produits");
check(
  "boutique non vérifiée : « Pas encore visible » et étape suivante",
  page.text.includes("Pas encore visible") &&
    !page.text.includes("En ligne") &&
    page.html.includes("/ma-boutique/verification"),
);
// Aperçu : la boutique telle qu'un client la verra, avant même la vérification, pour son seul vendeur
page = await sellerWeb.get("/ma-boutique/apercu");
check(
  "aperçu avant vérification : produit visible, bandeau, boutons inactifs",
  page.text.includes("Aperçu de votre boutique") &&
    page.html.includes(`/ma-boutique/apercu/${product}`) &&
    page.text.includes("Pas encore vérifiée") &&
    /<button[^>]*disabled[^>]*>Suivre/.test(page.html),
  page.text.slice(0, 300),
);
page = await sellerWeb.get(`/ma-boutique/apercu/${product}`);
check("photo avant vérification : fermée au public", (await fetchPhoto()).status === 404);
let seen = await fetchPhoto(sellerWeb);
check(
  "photo avant vérification : visible par son vendeur, jamais mise en cache partagé",
  seen.status === 200 && seen.headers.get("cache-control").startsWith("private"),
  `${seen.status} ${seen.headers.get("cache-control")}`,
);
check("aperçu de la fiche", page.text.includes("Contacter") && page.text.includes("Aperçu de votre boutique"));
check("aperçu fermé à un client", !(await site.get("/ma-boutique/apercu")).html.includes(`apercu/${product}`));
check("boutique non vérifiée : page publique introuvable", !(await browser().get(boutique)).html.includes(title));
sql(`update public.products set status = 'hidden' where id = '${product}'`);
page = await sellerWeb.get("/ma-boutique/apercu");
check("aperçu : produit masqué absent", !page.html.includes(`apercu/${product}`));
sql(`update public.products set status = 'active' where id = '${product}'`);
sql(`update public.sellers set status = 'verified' where id = '${S}'`);

{
  seen = await fetchPhoto();
  check(
    "photo en ligne : servie au public, gardée 5 minutes",
    seen.status === 200 && seen.headers.get("cache-control") === "public, max-age=300, must-revalidate",
    `${seen.status} ${seen.headers.get("cache-control")}`,
  );
  const thumb = await fetchPhoto(null, `/photos/${key}?l=480`);
  check("vignette réduite", (await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).width === 480);
  const again = await fetchPhoto(null, `/photos/${key}`, { "if-none-match": seen.headers.get("etag") });
  check("photo déjà reçue : « inchangée »", again.status === 304, again.status);
  check(
    "stockage : l'ancienne adresse publique ne répond plus",
    !(await fetch(`${URL_}/storage/v1/object/public/products/${key}`)).ok,
  );
  check(
    "optimiseur d'images fermé aux photos",
    (await fetchPhoto(null, `/_next/image?url=/photos/${key}&w=640&q=75`)).status === 400,
  );
  for (const [label, close, reopen] of [
    [
      "boutique suspendue",
      `sellers set status = 'suspended' where id = '${S}'`,
      `sellers set status = 'verified' where id = '${S}'`,
    ],
    [
      "boutique fermée",
      `sellers set deleted_at = now() where id = '${S}'`,
      `sellers set deleted_at = null where id = '${S}'`,
    ],
    [
      "produit retiré",
      `products set status = 'removed' where id = '${product}'`,
      `products set status = 'active' where id = '${product}'`,
    ],
  ]) {
    sql(`update public.${close}`);
    const hidden = (await fetchPhoto(null, `/equipe/photos/${key}`)).status;
    check(`${label} : rien par l'adresse de l'équipe sans session`, hidden === 404, hidden);
    const closed = await fetchPhoto(null, `/photos/${key}`, { "if-none-match": seen.headers.get("etag") });
    check(`${label} : photo coupée, même pour qui l'avait`, closed.status === 404, closed.status);
    const staffSees = (await fetchPhoto(desk, `/equipe/photos/${key}`)).status;
    check(`${label} : l'équipe la voit encore`, staffSees === 200, staffSees);
    sql(`update public.${reopen}`);
    check(`${label} puis rétabli : photo de retour`, (await fetchPhoto()).status === 200);
  }
}

// --- Deux espaces étanches : on ne passe de l'un à l'autre qu'avec un nouveau code -----------------
const goesTo = (r, space) => (r.location ?? r.html).includes(`/connexion?espace=${space}`);
check(
  "aucun choix Client / Vendeur à la connexion",
  !(await browser().get("/connexion")).html.includes('name="space"'),
);
page = await sellerWeb.get("/mon-espace");
check("vendeur : l'espace client reste fermé", goesTo(page, "client") && !page.text.includes("Favoris ("));
page = await sellerWeb.get("/ma-boutique");
check(
  "vendeur : ni « Vendre sur Gapin » ni « Mon espace »",
  page.text.includes("Espace vendeur") && !/Vendre sur Gapin|Mon espace/.test(page.text),
  page.text.slice(0, 300),
);
done = await sellerWeb.act("contactSeller", [S, product, "42"]);
check("vendeur : contacter comme client refusé", !!done.value?.error && !done.value.url);
done = await sellerWeb.act("toggle", ["favorite", product, true]);
check("vendeur : favori refusé", !!done.value?.error);
page = await sellerWeb.get("/ma-boutique/compte");
check("vendeur : ses données et la déconnexion", page.text.includes("Télécharger mes données"));
// Bascule sans code, pour le même compte déjà connecté
const codesBefore = sentCodes(P(0)).length;
page = await sellerWeb.get("/connexion?espace=client");
check("bascule proposée sans code", page.text.includes("Espace client") && !page.html.includes('name="contact"'));
await sellerWeb.act("switchSpace", ["client"], { origin: "https://evil.test" });
check("bascule depuis un autre site refusée", goesTo(await sellerWeb.get("/mon-espace"), "client"));
await sellerWeb.act("switchSpace", ["client"]);
page = await sellerWeb.get("/mon-espace");
check("espace client ouvert", page.text.includes("Favoris"), page.text.slice(0, 200));
check("boutique refermée côté client", goesTo(await sellerWeb.get("/ma-boutique"), "vendeur"));
done = await sellerWeb.act("setProductStatus", [product, "hidden"]);
check("gestion refusée côté client", !!done.value?.error, done.reply.slice(0, 300));
await sellerWeb.act("switchSpace", ["seller"]);
page = await sellerWeb.get("/ma-boutique");
check(
  "retour à la boutique, toujours sans code",
  page.text.includes(shopName) && sentCodes(P(0)).length === codesBefore,
);
// Le formulaire de la boutique : un nouveau numéro WhatsApp attend le code envoyé au vendeur
const numberOf = () => sql(`select encode(whatsapp_hmac,'hex') from private.seller_private where seller_id='${S}'`);
const webNumber = numberOf();
const newNumber = (code) => {
  const form = new FormData();
  form.set("name", shopName);
  form.set("marketId", "");
  form.set("whatsapp", P(4));
  form.set("code", code);
  return sellerWeb.act("saveIdentity", [form]);
};
sql(`update auth.users set confirmation_sent_at = now() - interval '2 minutes', recovery_sent_at = now() - interval '2 minutes'
     where id = '${seller.user.id}'`);
done = await newNumber("");
check("boutique : code demandé avant de changer le numéro", !!done.value?.confirm, done.reply.slice(0, 300));
check("boutique : rien ne change sans le code", numberOf() === webNumber);
await pause(300);
done = await newNumber("000000");
check("boutique : code faux refusé", !!done.value?.error && numberOf() === webNumber, done.reply.slice(0, 300));
done = await newNumber(sentCodes(P(0)).at(-1)?.code);
check(
  "boutique : numéro changé avec le code",
  done.value?.ok === true && numberOf() !== webNumber,
  done.reply.slice(0, 300),
);
check(
  "boutique : la session reste ouverte côté vendeur",
  (await sellerWeb.get("/ma-boutique")).text.includes(shopName),
);
sql(`update public.sellers set status = 'verified' where id = '${S}'`);
// La page ouverte demande l'état de la boutique : il change dès que l'équipe décide
const stateOf = async (who) => {
  const res = await who.get("/api/me/state");
  return { status: res.status, stamp: res.status === 200 ? JSON.parse(res.html).stamp : null };
};
const stateBefore = await stateOf(sellerWeb);
sql(`update public.sellers set status = 'suspended' where id = '${S}'`);
const stateAfter = await stateOf(sellerWeb);
check(
  "état de la boutique : change avec la décision de l'équipe",
  !!stateBefore.stamp && stateBefore.stamp !== stateAfter.stamp,
);
sql(`update public.sellers set status = 'verified' where id = '${S}'`);
// Pastille de l'en-tête : une notification non lue dans chaque espace
sql(`insert into public.notifications (user_id, kind, title)
  select user_id, 'verification', 'Essai pastille' from private.seller_private where seller_id = '${S}'`);
check("pastille vendeur dans l'en-tête", (await sellerWeb.get("/ma-boutique/produits")).text.includes("non lue"));
const clientState = await stateOf(site);
check(
  "état : un client n'a que celui de son espace",
  clientState.status === 200 && clientState.stamp.startsWith("client::"),
);
check("état : refusé à un visiteur", (await stateOf(browser())).status === 403);
check("état de l'équipe : refusé sans session d'équipe", (await sellerWeb.get("/equipe/etat")).status === 403);
await site.act("switchSpace", ["seller"]);
check("client sans boutique : pas d'espace vendeur", !(await site.get("/ma-boutique")).html.includes(shopName));
const passerby = browser();
await passerby.act("switchSpace", ["seller"]);
check("visiteur : aucune bascule", goesTo(await passerby.get("/ma-boutique"), "vendeur"));
const complaint = new FormData();
complaint.set("reason", sql("select min(id) from public.report_reasons"));
done = await site.act("report", ["seller", S, complaint]);
check("signalement envoyé", done.value?.ok === true, done.reply.slice(0, 300));
done = await site.act("report", ["seller", S, complaint]);
check("signalement en double refusé", !!done.value?.error);
const sendViews = (origin) =>
  fetch(`${APP}/api/views`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ products: [product], shops: [S] }),
  });
check("vues envoyées depuis un autre site refusées", (await sendViews("https://evil.test")).status === 403);
check("lot de vues accepté", (await sendViews(APP)).status === 204);
check(
  "vues comptées pour le produit et la boutique",
  sql(`select concat_ws(' ', (select views from public.product_stats_daily where product_id = '${product}'),
    (select shop_views from public.seller_stats_daily where seller_id = '${S}' and day = current_date))`) === "1 1",
);
check(
  "réglages : langue et pays",
  (await site.get("/mon-espace?rubrique=reglages")).text.includes("Télécharger mes données"),
);
const webCookie = [...site.jar].map(([n, v]) => `${n}=${v}`).join("; ");
const mine = await api("/api/moi/export", { method: "GET", headers: { cookie: webCookie } });
check(
  "export : mes données, pas celles du vendeur",
  mine.status === 200 && JSON.stringify(mine.body).includes("Ana") && !JSON.stringify(mine.body).includes(digits(P(0))),
  `${mine.status}`,
);
page = await site.submit("/mon-espace?rubrique=reglages", 'name="country"', { country: "CM" });
page = await site.get("/");
check(
  "pays pas encore ouvert : écran prévu",
  page.text.includes("Cameroun") && page.text.includes("Revenir au Gabon"),
  page.text.slice(0, 200),
);
site.jar.set("gapin_pays", "GA");

// --- Un texte change : on le redemande ---------------------------------------------------------
sql(`update private.platform_settings set value = '"essai-v2"' where key = 'terms_version'`);
page = await site.get("/mon-espace");
check("nouvelle version : accord redemandé", page.html.includes('name="terms_version"'), page.text.slice(0, 200));
const consent = new FormData();
consent.set("terms", "on");
consent.set("terms_version", "essai-v2");
done = await site.act("acceptTexts", [consent]);
check("accord enregistré", done.value?.ok === true, done.reply.slice(0, 300));
page = await site.get("/mon-espace");
check("accord donné : plus de demande", !page.html.includes('name="terms_version"'));
sql(`update private.platform_settings set value = '"brouillon"' where key = 'terms_version'`);

sql(`update auth.users set confirmation_sent_at = now() - interval '2 minutes', recovery_sent_at = now() - interval '2 minutes'
     where phone = '${digits(P(9))}'`);
sql(`delete from private.rate_limits`);
done = await site.act("closeAccount", [""]);
check("suppression : un code est demandé", !!done.value?.confirm && !done.value.ok, done.reply.slice(0, 300));
await pause(300);
done = await site.act("closeAccount", ["000000"]);
check("suppression : code faux refusé", !!done.value?.error && !done.value.ok, done.reply.slice(0, 300));
done = await site.act("closeAccount", [sentCodes(P(9)).at(-1)?.code]);
check("compte fermé", done.value?.ok === true, done.reply.slice(0, 300));
page = await site.get("/mon-espace");
check("compte fermé : déconnecté", !page.text.includes("Ana"));

// --- Ménage des photos : seul ce qui ne reviendra pas est effacé du stockage ---------------------
const photoFiles = async () => (await admin.storage.from("products").list(`${S}/${product}`)).data.map((f) => f.name);
const cron = () => api("/api/cron/purge", { token: process.env.CRON_SECRET, method: "GET" });
sql(`update public.sellers set status = 'suspended' where id = '${S}'`);
expect("ménage, boutique suspendue", await cron(), 200);
check("boutique suspendue : photo gardée", (await photoFiles()).includes("essai.webp"));
sql(`update public.products set deleted_at = now() - interval '2 days' where id = '${product}'`);
expect("ménage, boutique signalée", await cron(), 200);
check("signalement ouvert : photo gardée comme preuve", (await photoFiles()).includes("essai.webp"));
sql(`update public.reports set status = 'closed' where target_id = '${S}'`);
const swept = await cron();
check(
  "produit supprimé : fichier et ligne effacés",
  swept.body.photos_purged >= 1 &&
    !(await photoFiles()).includes("essai.webp") &&
    sql(`select count(*) from public.product_images where storage_key = '${key}'`) === "0",
  JSON.stringify(swept.body),
);

const missing = await fetch(`${APP}/page-inconnue`);
check("page introuvable en français", missing.status === 404 && (await missing.text()).includes("Page introuvable"));

// --- Application installable ---------------------------------------------------------------------
const manifest = await (await fetch(`${APP}/manifest.webmanifest`)).json();
const icons = await Promise.all(manifest.icons.map(async (i) => (await fetch(APP + i.src)).ok));
check("manifeste : autonome, icônes servies", manifest.display === "standalone" && icons.every(Boolean));
const away = await fetch(`${APP}/hors-ligne`);
check("page hors connexion sans session", away.status === 200 && !away.headers.has("set-cookie"));
const sw = await (await fetch(`${APP}/sw.js`)).text();
check("service worker : rien ajouté au stockage après l'installation", !/cache\.put|\.add\(/.test(sw));
const home = await (await fetch(`${APP}/recherche`)).text();
const team = await (await fetch(`${APP}/equipe/connexion`)).text();
check(
  "manifeste sur le site, pas sur le back-office",
  home.includes("manifest.webmanifest") && !team.includes("manifest.webmanifest"),
);

console.log(failed ? `${failed} échec(s)` : "Tout passe");
process.exit(failed ? 1 : 0);
