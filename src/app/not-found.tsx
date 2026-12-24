import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/footer";
import { btn, Logo, Screen } from "@/components/ui";
import { t } from "@/i18n";

export const metadata: Metadata = { title: "Page introuvable – Gapin" };

export default function NotFound() {
  return (
    <>
      <main className="flex flex-1 flex-col items-center justify-center px-5">
        <Link href="/" aria-label={t.header.logo}>
          <Logo width={147} height={48} />
        </Link>
        <Screen title={t.notFound.title}>
          <p className="leading-normal text-ardoise">{t.notFound.text}</p>
          <Link href="/" className={btn.navy}>
            {t.notFound.back}
          </Link>
        </Screen>
      </main>
      <Footer />
    </>
  );
}
