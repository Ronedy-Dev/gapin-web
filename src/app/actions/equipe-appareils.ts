"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { equipe } from "@/i18n/equipe";
import { hashOf } from "@/server/fields";
import { clientIp, hashIp } from "@/server/login";
import { requireStaff } from "@/server/staff";
import { adminClient } from "@/server/supabase-admin";

export type Device =
  | { step: "idle"; error?: string; done?: string }
  | { step: "scan"; factorId: string; qr: string; secret: string; error?: string };

const t = equipe.devices;

/** Ajout et retrait d'un appareil du membre connecté. Il faut déjà être passé par la double authentification. */
export async function manageDevice(prev: Device, form: FormData): Promise<Device> {
  const { supabase } = await requireStaff();
  const mfa = supabase.auth.mfa;
  const intent = String(form.get("intent") ?? "");
  const factors = await mfa.listFactors();
  if (factors.error) return { step: "idle", error: equipe.login.failed };

  if (intent === "add") {
    const name = z.string().trim().min(2).max(40).safeParse(form.get("name"));
    if (!name.success) return { step: "idle", error: t.badName };
    // Les ajouts abandonnés sont effacés avant d'en commencer un autre
    for (const f of factors.data.all.filter((f) => f.status === "unverified")) await mfa.unenroll({ factorId: f.id });
    const made = await mfa.enroll({ factorType: "totp", issuer: "Gapin", friendlyName: name.data });
    if (made.error) return { step: "idle", error: t.badName };
    return { step: "scan", factorId: made.data.id, qr: made.data.totp.qr_code, secret: made.data.totp.secret };
  }

  const factorId = z.guid().safeParse(form.get("factorId"));
  if (!factorId.success) return { step: "idle", error: equipe.login.failed };

  if (intent === "confirm" && prev.step === "scan") {
    const code = String(form.get("code") ?? "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) return { ...prev, error: equipe.login.badCode };
    const { data: me } = await supabase.auth.getUser();
    const key = hashOf("email", `equipe:totp:${me.user?.id}`).toString("hex");
    const ip = await clientIp();
    const allowed = await adminClient().rpc("begin_verify", { p_target: key, p_ip: hashIp(ip)! });
    if (allowed.data !== true) return { ...prev, error: equipe.login.tooMany };
    if ((await mfa.challengeAndVerify({ factorId: factorId.data, code })).error)
      return { ...prev, error: equipe.login.badCode };
    await adminClient().rpc("verify_ok", { p_target: key });
    await supabase.rpc("log_my_device", { p_added: true }); // sans effet tant que la migration manque
    refresh();
    return { step: "idle", done: t.done };
  }

  if (intent === "remove") {
    if (!factors.data.totp.some((f) => f.id === factorId.data) || factors.data.totp.length < 2)
      return { step: "idle", error: t.last };
    // Au journal d'abord : retirer l'appareil peut fermer la session
    await supabase.rpc("log_my_device", { p_added: false });
    if ((await mfa.unenroll({ factorId: factorId.data })).error) return { step: "idle", error: equipe.login.failed };
    refresh();
    return { step: "idle", done: t.removed };
  }
  return { step: "idle" };
}
