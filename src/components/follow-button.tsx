"use client";

import { useOptimistic, useTransition } from "react";
import { toggle } from "@/app/actions/client";
import { t } from "@/i18n";
import { useApp, useSession } from "./providers";

export const followStyle =
  "h-12 min-w-28 rounded-full border-2 border-bleu bg-white px-[22px] font-titre text-[15px] font-semibold transition-colors aria-pressed:bg-bleu aria-pressed:text-white";

export function FollowButton({ sellerId, slug }: { sellerId: string; slug: string }) {
  const session = useSession();
  const { openLogin, toast } = useApp();
  const [on, show] = useOptimistic(!!session?.follows.includes(sellerId));
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        if (session?.shop?.slug === slug) return toast(t.errors.own_shop);
        if (!session?.has_profile) return openLogin();
        if (session.space !== "client") return toast(t.errors.wrong_space);
        start(async () => {
          show(!on);
          const result = await toggle("follow", sellerId, !on);
          if ("error" in result) toast(result.error);
        });
      }}
      className={followStyle}
    >
      {on ? t.shop.following : t.shop.follow}
    </button>
  );
}
