"use client";

import Link from "next/link";
import { t } from "@/i18n";
import { useApp, useSession } from "./providers";

const style = "flex h-11 items-center px-3 text-sm font-medium";

export function AccountButton() {
  const session = useSession();
  const { openLogin } = useApp();
  if (session?.has_profile)
    return (
      <Link href="/mon-espace" className={style}>
        {t.header.space}
      </Link>
    );
  // Sans JavaScript, le lien mène à la page de connexion
  return (
    <a
      href="/connexion"
      onClick={(e) => {
        e.preventDefault();
        openLogin();
      }}
      className={style}
    >
      {t.header.login}
    </a>
  );
}
