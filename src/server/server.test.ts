import { describe, expect, test } from "vitest";
import sharp from "sharp";
import { isCronRequest } from "./cron";
import { isSameOrigin } from "./csrf";
import { reencodeImage } from "./images";
import { loginPhone, phoneE164, whatsappLink } from "./phone";

const req = (method: string, headers: Record<string, string>) =>
  new Request("http://gapin.test/api", { method, headers: { host: "gapin.test", ...headers } });

describe("CSRF", () => {
  test("écriture depuis notre origine acceptée", () =>
    expect(isSameOrigin(req("POST", { origin: "http://gapin.test" }))).toBe(true));
  test.each<Record<string, string>>([{}, { origin: "http://evil.test" }, { origin: "null" }])(
    "écriture refusée %o",
    (h) => expect(isSameOrigin(req("POST", h))).toBe(false),
  );
  test("lecture déclenchée par un autre site refusée", () =>
    expect(isSameOrigin(req("GET", { "sec-fetch-site": "cross-site" }))).toBe(false));
});

test("secret des tâches planifiées", () => {
  const s = "x".repeat(32);
  expect(isCronRequest(`Bearer ${s}`, s)).toBe(true);
  expect(isCronRequest("Bearer faux", s)).toBe(false);
  expect(isCronRequest("Bearer ", "")).toBe(false);
  expect(isCronRequest(`Bearer court`, "court")).toBe(false);
});

test("numéro et lien WhatsApp", () => {
  expect(phoneE164.parse("+241 74 00-00.01")).toBe("+24174000001");
  expect(phoneE164.safeParse("074000001").success).toBe(false);
  const url = whatsappLink("+24174000001", {
    title: "Basket & Co?",
    price: 15000,
    currency: "XAF",
    size: "42",
    shoes: true,
  });
  expect(url.startsWith("https://wa.me/24174000001?text=")).toBe(true);
  expect(new URL(url).searchParams.get("text")).toBe(
    "Bonjour, je vous contacte depuis Gapin pour « Basket & Co? » à 15\u00a0000\u00a0FCFA, pointure 42. Est-ce disponible ?",
  );
});

describe("images", () => {
  test("métadonnées supprimées", async () => {
    const input = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#14325c" } })
      .withExif({ IFD0: { Copyright: "secret" } })
      .jpeg()
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    expect((await sharp(await reencodeImage(input)).metadata()).exif).toBeUndefined();
  });
  test.each(["<svg xmlns='http://www.w3.org/2000/svg' width='1' height='1'/>", "pas une image"])(
    "fichier refusé : %s",
    async (content) => {
      await expect(reencodeImage(Buffer.from(content))).rejects.toMatchObject({ status: 415 });
    },
  );
});

test("numéro de connexion limité aux pays ouverts", () => {
  const open = ["GA"];
  for (const input of ["077 00 00 01", "77000001", "+241 77 00 00 01", "+241 077 00 00 01", "00241 77000001"])
    expect(loginPhone(input, "GA", open)).toBe("+24177000001");
  expect(loginPhone("+33 6 12 34 56 78", "GA", open)).toBeNull();
  expect(loginPhone("06 12 34 56 78", "FR", open)).toBeNull();
  expect(loginPhone("abc", "GA", open)).toBeNull();
  expect(phoneE164.parse("+241 077 00 00 01")).toBe("+24177000001");
});
