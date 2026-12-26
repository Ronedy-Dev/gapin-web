"use client";

import Link from "next/link";
import { t } from "@/i18n";
import { useApp, useSession } from "./providers";
import { UnreadBadge } from "./unread-badge";

const style = "flex h-11 items-center px-1.5 text-sm font-medium whitespace-nowrap lg:px-3";

export function AccountButton() {
  const session = useSession();
  const { openLogin } = useApp();
  if (session?.has_profile)
    return (
      <Link href="/mon-espace" className={style}>
        {t.header.space}
        <UnreadBadge count={session.unread.client} />
      </Link>
    );
  // Sans JavaScript, le lien mène à la page de connexion
  return (
    <a
      href="/connexion"
      onClick={(e) => {
        e.preventDefault();
        openLogin({ kind: "login" });
      }}
      className={style}
    >
      <span className="lg:hidden">{t.header.loginShort}</span>
      <span className="max-lg:hidden">{t.header.login}</span>
    </a>
  );
}
