import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import { z } from "zod";
import { t } from "@/i18n";
import { price } from "@/lib/format";

/** Numéro au format international (E.164). Le « 0 » national saisi après l'indicatif est retiré. */
export const phoneE164 = z
  .string()
  .max(25)
  .transform((v) => {
    const compact = v.replace(/[\s.-]/g, "");
    return (compact.startsWith("+") && parsePhoneNumberFromString(compact)?.number) || compact;
  })
  .pipe(z.string().regex(/^\+[1-9][0-9]{7,14}$/));

/**
 * Numéro saisi à la connexion → format international, limité aux pays ouverts
 * (protège contre la fraude aux SMS vers des numéros étrangers surtaxés).
 */
export function loginPhone(input: string, country: string, allowed: string[]): string | null {
  if (!allowed.includes(country) || input.length > 25) return null;
  const value = input.trim().replace(/^00/, "+");
  const phone = parsePhoneNumberFromString(value, { defaultCountry: country as CountryCode, extract: false });
  if (!phone?.isValid() || !phone.country || !allowed.includes(phone.country)) return null;
  return phone.number;
}

type Item = { title: string | null; price: number | null; currency: string; size?: string | null; shoes?: boolean };

/** Lien WhatsApp avec le message prérempli des maquettes. */
export function whatsappLink(phone: string, item: Item | null) {
  const size = item?.size ? `${(item.shoes ? t.product.shoeSize : t.product.size).toLowerCase()} ${item.size}` : null;
  const text = item?.title
    ? t.contact.message(item.title, item.price == null ? null : price(item.price, item.currency), size)
    : t.contact.general;
  return `https://wa.me/${phone.slice(1)}?text=${encodeURIComponent(text)}`;
}
