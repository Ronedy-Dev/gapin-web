import type { Channel } from "@/server/channels";

export type LoginState = {
  step: "contact" | "code" | "profile" | "done";
  channel?: Channel;
  value?: string;
  target?: string;
  error?: string;
  info?: string;
  name?: string;
  shop?: { name: string; slug: string; status: string };
};
