import { createHmac, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { channelsSetting, route } from "./channels";
import { deliver } from "./send-code";
import { isHuman } from "./turnstile";
import { isSignedHook } from "./webhook";

const PHONE = "+24100000001";
const CODE = "654321";
const online = { NEXT_PUBLIC_SUPABASE_URL: "https://exemple.supabase.co" };
const whatsapp = { WHATSAPP_TOKEN: "t".repeat(40), WHATSAPP_PHONE_ID: "123456", WHATSAPP_TEMPLATE: "code_gapin" };
const twilio = {
  TWILIO_ACCOUNT_SID: `AC${"0".repeat(32)}`,
  TWILIO_API_KEY: `SK${"0".repeat(32)}`,
  TWILIO_API_SECRET: "s".repeat(32),
  TWILIO_MESSAGING_SERVICE_SID: `MG${"0".repeat(32)}`,
};
const set = (env: Record<string, string>) => Object.entries(env).forEach(([k, v]) => vi.stubEnv(k, v));
let logs: string[];
beforeEach(() => {
  logs = [];
  for (const level of ["info", "error"] as const)
    vi.spyOn(console, level).mockImplementation((...a) => void logs.push(a.join(" ")));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("voies d'envoi", () => {
  test("WhatsApp puis SMS en secours", () =>
    expect(route("whatsapp", ["whatsapp", "sms"])).toEqual(["whatsapp", "sms"]));
  test("une voie coupée n'est jamais utilisée", () => {
    expect(route("whatsapp", ["sms"])).toEqual(["sms"]);
    expect(route("whatsapp", ["whatsapp"])).toEqual(["whatsapp"]);
    expect(route("sms", ["whatsapp", "email"])).toEqual([]);
  });
  test("réglage illisible : aucune voie", () => expect(channelsSetting.parse(["pigeon"])).toEqual([]));

  test("WhatsApp répond : pas de SMS, format attendu par Meta", async () => {
    set({ ...online, ...whatsapp, ...twilio });
    const fetch = vi.fn(async () => Response.json({ messages: [{ id: "x" }] }));
    vi.stubGlobal("fetch", fetch);
    expect(await deliver(["whatsapp", "sms"], PHONE, CODE)).toBe("whatsapp");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v25.0/123456/messages");
    const body = JSON.parse(String(init.body));
    expect(body.to).toBe("24100000001");
    expect(body.template.components.map((c: { parameters: { text: string }[] }) => c.parameters[0].text)).toEqual([
      CODE,
      CODE,
    ]);
  });
  test("WhatsApp en panne : le SMS part, et rien de personnel dans les journaux", async () => {
    set({ ...online, ...whatsapp, ...twilio });
    const fetch = vi.fn(async (url: string) =>
      url.includes("facebook") ? Response.json({ error: PHONE }, { status: 500 }) : Response.json({}, { status: 201 }),
    );
    vi.stubGlobal("fetch", fetch);
    expect(await deliver(["whatsapp", "sms"], PHONE, CODE)).toBe("sms");
    const form = (fetch.mock.calls[1] as unknown as [string, { body: URLSearchParams }])[1].body;
    expect(form.get("To")).toBe(PHONE);
    expect(form.get("Body")).toContain(CODE);
    expect(logs.join()).not.toMatch(/24100000001|654321/);
  });
  test("en ligne sans identifiants : échec clair, jamais de simulation", async () => {
    set(online);
    expect(await deliver(["whatsapp", "sms"], PHONE, CODE)).toBeNull();
    expect(logs.join()).not.toMatch(/24100000001|654321/);
  });
  test("base locale : envoi simulé", async () => {
    set({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" });
    expect(await deliver(["whatsapp"], PHONE, CODE)).toBe("whatsapp");
    expect(logs.join()).toContain(CODE);
  });
});

test("anti-robot : obligatoire en ligne", async () => {
  set({ ...online, TURNSTILE_SECRET_KEY: "" });
  expect(await isHuman("jeton", null)).toBe(false);
  set({ TURNSTILE_SECRET_KEY: "secret" });
  expect(await isHuman("", null)).toBe(false);
  vi.stubGlobal("fetch", async () => Response.json({ success: false }));
  expect(await isHuman("jeton", null)).toBe(false);
  vi.stubGlobal("fetch", async () => Response.json({ success: true }));
  expect(await isHuman("jeton", null)).toBe(true);
  vi.stubGlobal("fetch", async () => Promise.reject(new Error("panne")));
  expect(await isHuman("jeton", null)).toBe(false);
});

describe("signature du hook Supabase", () => {
  const key = randomBytes(32);
  const secret = `v1,whsec_${key.toString("base64")}`;
  const now = Date.now();
  const sign = (body: string, at = now) => {
    const ts = String(Math.floor(at / 1000));
    const mac = createHmac("sha256", key).update(`msg_1.${ts}.${body}`).digest("base64");
    return new Headers({ "webhook-id": "msg_1", "webhook-timestamp": ts, "webhook-signature": `v1,${mac}` });
  };
  test("signature juste acceptée, aussi pendant une rotation", () => {
    expect(isSignedHook(sign("{}"), "{}", secret, now)).toBe(true);
    expect(isSignedHook(sign("{}"), "{}", `v1,whsec_${randomBytes(32).toString("base64")}|${secret}`, now)).toBe(true);
  });
  test("tout le reste refusé", () => {
    expect(isSignedHook(sign("{}"), '{"a":1}', secret, now)).toBe(false);
    expect(isSignedHook(sign("{}", now - 600_000), "{}", secret, now)).toBe(false);
    expect(isSignedHook(sign("{}"), "{}", undefined, now)).toBe(false);
    expect(isSignedHook(sign("{}"), "{}", "v1,whsec_", now)).toBe(false);
    expect(isSignedHook(new Headers(), "{}", secret, now)).toBe(false);
  });
});
