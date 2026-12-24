import "server-only";
import { z } from "zod";
import { blankToUndefined, isLocalSupabase } from "./env";

/*
 * Envoi d'un code par WhatsApp (API Cloud de Meta) ou SMS (Twilio).
 * Sans identifiants, l'envoi est simulé, mais seulement sur une base locale. En ligne, il échoue clairement.
 */
const whatsappEnv = z.object({
  WHATSAPP_TOKEN: z.string().min(20),
  WHATSAPP_PHONE_ID: z.string().regex(/^\d+$/),
  WHATSAPP_TEMPLATE: z.string().regex(/^[a-z0-9_]+$/),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().default("fr"),
  WHATSAPP_API_VERSION: z
    .string()
    .regex(/^v\d+\.\d+$/)
    .default("v25.0"),
});
const twilioEnv = z.object({
  TWILIO_ACCOUNT_SID: z.string().regex(/^AC[0-9a-f]{32}$/i),
  TWILIO_API_KEY: z.string().regex(/^SK[0-9a-f]{32}$/i),
  TWILIO_API_SECRET: z.string().min(20),
  TWILIO_MESSAGING_SERVICE_SID: z.string().regex(/^MG[0-9a-f]{32}$/i),
});

type Sender = (phone: string, code: string, timeoutMs: number) => Promise<void>;

async function post(url: string, init: RequestInit, timeoutMs: number) {
  const res = await fetch(url, { ...init, method: "POST", redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`provider_${res.status}`); // le corps peut contenir le numéro : jamais journalisé
}

const senders: Record<"whatsapp" | "sms", () => Sender | null> = {
  whatsapp() {
    const env = whatsappEnv.safeParse(blankToUndefined(process.env));
    if (!env.success) return null;
    const e = env.data;
    return (phone, code, timeoutMs) => {
      const text = [{ type: "text", text: code }];
      return post(
        `https://graph.facebook.com/${e.WHATSAPP_API_VERSION}/${e.WHATSAPP_PHONE_ID}/messages`,
        {
          headers: { Authorization: `Bearer ${e.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: phone.slice(1),
            type: "template",
            template: {
              name: e.WHATSAPP_TEMPLATE,
              language: { code: e.WHATSAPP_TEMPLATE_LANGUAGE },
              // Meta exige le code deux fois : dans le texte et dans le bouton « Copier »
              components: [
                { type: "body", parameters: text },
                { type: "button", sub_type: "url", index: "0", parameters: text },
              ],
            },
          }),
        },
        timeoutMs,
      );
    };
  },
  sms() {
    const env = twilioEnv.safeParse(blankToUndefined(process.env));
    if (!env.success) return null;
    const e = env.data;
    return (phone, code, timeoutMs) =>
      post(
        `https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`,
        {
          headers: {
            Authorization: `Basic ${Buffer.from(`${e.TWILIO_API_KEY}:${e.TWILIO_API_SECRET}`).toString("base64")}`,
          },
          body: new URLSearchParams({
            To: phone,
            MessagingServiceSid: e.TWILIO_MESSAGING_SERVICE_SID,
            Body: `Votre code Gapin : ${code}. Ne le donnez à personne.`,
            ValidityPeriod: "600",
          }),
        },
        timeoutMs,
      );
  },
};

const simulate =
  (channel: string): Sender =>
  async (phone, code) =>
    console.info(`[envoi simulé, base locale] ${channel} ${phone} code ${code}`);

/** Essaie chaque voie dans l'ordre. Supabase attend la réponse 5 s au plus : 2 s par voie. */
export async function deliver(channels: ("whatsapp" | "sms")[], phone: string, code: string) {
  for (const channel of channels) {
    const send = senders[channel]() ?? (isLocalSupabase() ? simulate(channel) : null);
    if (!send) {
      console.error("code_channel_not_configured", channel);
      continue;
    }
    try {
      await send(phone, code, 2000);
      return channel;
    } catch (e) {
      console.error("code_send_failed", channel, e instanceof Error ? e.message.slice(0, 40) : "unknown");
    }
  }
  return null;
}
