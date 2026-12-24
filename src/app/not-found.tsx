import type { Metadata } from "next";
import Link from "next/link";
import { btn, Screen } from "@/components/ui";
import { t } from "@/i18n";

export const metadata: Metadata = { title: "Page introuvable – Gapin" };

export default function NotFound() {
  return (
    <Screen title={t.notFound.title}>
      <p className="leading-normal text-ardoise">{t.notFound.text}</p>
      <Link href="/" className={btn.navy}>
        {t.notFound.back}
      </Link>
    </Screen>
  );
}
