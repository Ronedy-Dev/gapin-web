import type { Metadata } from "next";
import Link from "next/link";
import { btn, Screen } from "@/components/ui";
import { t } from "@/i18n";

export const metadata: Metadata = { title: "Vendre sur Gapin", robots: { index: false } };

// Page d'attente : l'inscription vendeur est le lot suivant
export default function Page() {
  return (
    <Screen title={t.sellPage.title}>
      <p className="leading-normal text-ardoise">{t.sellPage.text}</p>
      <Link href="/" className={btn.outline}>
        {t.notFound.back}
      </Link>
    </Screen>
  );
}
