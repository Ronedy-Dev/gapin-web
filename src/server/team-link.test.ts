import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openLink, sealLink } from "./team-link";

describe("liens de l'équipe", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "test");
    vi.stubEnv("GAPIN_ENCRYPTION_KEY_V1", randomBytes(32).toString("base64"));
    vi.stubEnv("GAPIN_HMAC_KEY", randomBytes(32).toString("base64"));
  });
  afterEach(() => vi.unstubAllEnvs());
  const hash = "a".repeat(56);

  it("relit un lien fabriqué par le serveur", () => {
    expect(openLink(sealLink("invite", hash))).toEqual({ type: "invite", hash });
  });
  it("refuse un jeton non scellé, un type échangé ou un lien modifié", () => {
    expect(openLink(`recovery.${hash}`)).toBeNull();
    const link = sealLink("invite", hash);
    expect(openLink(link.replace("invite.", "recovery."))).toBeNull();
    expect(openLink(`${link.slice(0, -4)}AAAA`)).toBeNull();
  });
});
