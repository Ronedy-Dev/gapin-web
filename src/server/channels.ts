import { z } from "zod";

/**
 * Voies d'envoi des codes. Le réglage « code_channels » de la base les active ou les coupe pour le web,
 * Android et iOS à la fois, sans changer le code ni remettre le site en ligne.
 */
export const CHANNELS = ["whatsapp", "sms", "email"] as const;
export type Channel = (typeof CHANNELS)[number];
export const channelsSetting = z.array(z.enum(CHANNELS)).catch([]);

/** Voies à essayer pour un message : celle demandée, puis le SMS en secours de WhatsApp. */
export function route(requested: Channel, enabled: Channel[]): ("whatsapp" | "sms")[] {
  const order: Channel[] = requested === "whatsapp" ? ["whatsapp", "sms"] : [requested];
  return order.filter((c): c is "whatsapp" | "sms" => c !== "email" && enabled.includes(c));
}
