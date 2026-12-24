import { z } from "zod";
import { channelsSetting, route } from "@/server/channels";
import { hashOf } from "@/server/fields";
import { deliver } from "@/server/send-code";
import { loginPhone } from "@/server/phone";
import { adminClient } from "@/server/supabase-admin";
import { isSignedHook } from "@/server/webhook";

const payload = z.object({
  user: z.object({ phone: z.string().optional(), new_phone: z.string().optional() }),
  sms: z.object({ otp: z.string().regex(/^\d{6}$/) }),
});

const refuse = (status: number, message: string) =>
  Response.json({ error: { http_code: status, message } }, { status });

/**
 * Appelé par Supabase Auth pour envoyer un code. Aucun message ne part sans :
 * 1. la signature de Supabase ; 2. un numéro d'un pays ouvert ; 3. une demande passée par NOTRE serveur
 *    (donc par l'anti-robot et les limites). Un appel direct à Supabase est ainsi sans effet.
 */
export async function POST(request: Request) {
  const body = await request.text();
  if (!isSignedHook(request.headers, body, process.env.SEND_SMS_HOOK_SECRET)) return refuse(401, "bad_signature");
  let data: z.infer<typeof payload>;
  try {
    data = payload.parse(JSON.parse(body));
  } catch {
    return refuse(400, "invalid_data");
  }
  const phone = `+${(data.user.new_phone || data.user.phone || "").replace(/^\+/, "")}`;
  const admin = adminClient();
  const [countries, status, pass] = await Promise.all([
    admin.from("countries").select("code").eq("status", "open"),
    admin.rpc("platform_status"),
    admin.rpc("take_code_channel", { p_target: hashOf("phone", phone).toString("hex") }),
  ]);
  const open = (countries.data ?? []).map((c) => c.code);
  if (!open.some((country) => loginPhone(phone, country, open) === phone)) return refuse(403, "country_closed");
  const requested = pass.data;
  if (requested !== "whatsapp" && requested !== "sms") return refuse(403, "not_requested");
  // 4xx et non 429/503 : sinon Supabase recommence et le client peut recevoir deux messages
  const enabled = channelsSetting.parse((status.data as { code_channels?: unknown } | null)?.code_channels);
  const sent = await deliver(route(requested, enabled), phone, data.sms.otp);
  // Supabase exige une réponse JSON, même vide
  return sent ? Response.json({}) : refuse(500, "send_failed");
}
