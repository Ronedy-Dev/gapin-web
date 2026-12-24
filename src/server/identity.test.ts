import { afterEach, describe, expect, it, vi } from "vitest";
import { identityOpen } from "./identity";

describe("envoi des pièces d'identité", () => {
  afterEach(() => vi.unstubAllEnvs());
  const open = (url: string, flag = "") => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.stubEnv("IDENTITY_UPLOAD", flag);
    return identityOpen();
  };

  it("est fermé en ligne sans autorisation explicite", () => {
    expect(open("https://abc.supabase.co")).toBe(false);
    expect(open("https://abc.supabase.co", "true")).toBe(false);
    expect(open("http://localhost.example.com")).toBe(false);
    expect(open("")).toBe(false);
  });
  it("est ouvert sur la base locale ou avec IDENTITY_UPLOAD=on", () => {
    expect(open("http://127.0.0.1:54321")).toBe(true);
    expect(open("https://abc.supabase.co", "on")).toBe(true);
  });
});
