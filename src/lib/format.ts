import { t } from "@/i18n";

const CURRENCIES: Record<string, string> = { XAF: "FCFA", XOF: "FCFA", NGN: "nairas" };
const TIME_ZONE = "Africa/Libreville";

export const currencyName = (code: string) => (CURRENCIES[code] ? `${CURRENCIES[code]} (${code})` : code);
export function price(amount: number | null, currency: string) {
  if (amount == null) return t.product.toDiscuss;
  return `${new Intl.NumberFormat("fr-FR").format(amount).replace(/\s/g, "\u00a0")}\u00a0${CURRENCIES[currency] ?? currency}`;
}
export const rating = (n: number) => n.toFixed(1).replace(".", ",");
export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: TIME_ZONE }).format(new Date(iso));
export const monthYear = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: TIME_ZONE }).format(new Date(iso));

/** « Chez Tantine Wax » → « TW » : deux initiales, sans les petits mots. */
export function initials(name: string) {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w) && !/^(chez|la|le|les|de|du|des|et)$/i.test(w));
  return (words.length ? words : [name])
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

const FEMININE = new Set(["CI", "GN", "CF", "MR", "TZ", "GQ", "GM", "GW", "TN", "LY", "ZM", "NA", "SL"]);
/** « au Gabon », « en Côte d’Ivoire », « en Angola » */
export const inCountry = (code: string, name: string) =>
  `${FEMININE.has(code) || /^[AEÉIOUY]/i.test(name) ? "en" : "au"} ${name}`;
/** « Marché de Nkembo », « Marché d’Akébé » */
export const marketTitle = (name: string) =>
  /^marché/i.test(name) ? name : `Marché ${/^[AEÉÈIOUY]/i.test(name) ? "d’" : "de "}${name}`;

/** Premier jour (AAAA-MM-JJ, temps universel comme la base) d'une période qui finit aujourd'hui. */
export const firstDay = (days: number) => new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
