/**
 * Contact public de Gapin, réglé chez l’hébergeur (jamais écrit dans le dépôt, qui est public).
 * Sans valeur, aucun lien n’est affiché.
 */
const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
const whatsapp = process.env.NEXT_PUBLIC_CONTACT_WHATSAPP?.replace(/\D/g, "");

export const contactLinks: [href: string, label: string][] = [
  ...(email ? [[`mailto:${email}`, email] as [string, string]] : []),
  ...(whatsapp ? [[`https://wa.me/${whatsapp}`, `WhatsApp +${whatsapp}`] as [string, string]] : []),
];
