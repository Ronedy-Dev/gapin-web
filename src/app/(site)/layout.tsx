import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { ConsentBanner } from "@/components/consent-banner";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { ServiceWorker } from "@/components/install-app";
import { Providers } from "@/components/providers";
import { platformStatus } from "@/lib/platform";
import { t } from "@/i18n";
import { getSession } from "@/server/session";
import type { Metadata } from "next";

// Installation proposée sur le site seulement, jamais dans le back-office
export const metadata: Metadata = { manifest: "/manifest.webmanifest", appleWebApp: { title: "Gapin" } };

async function loginOptions() {
  const status = await platformStatus();
  return {
    channels: status.code_channels,
    termsVersion: status.terms_version,
    turnstileKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined,
  };
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <Providers session={getSession()} login={loginOptions()}>
      <a
        href="#contenu"
        className="absolute top-2 -left-[9999px] z-20 rounded-[10px] bg-bleu px-3.5 py-2.5 text-white focus:left-3"
      >
        {t.skip}
      </a>
      <Header />
      <main
        id="contenu"
        className="mx-auto w-full max-w-[1200px] flex-1 px-5 pb-10 has-[>[data-centre]]:flex has-[>[data-centre]]:flex-col has-[>[data-centre]]:justify-center"
      >
        <Suspense>
          <ConsentBanner />
        </Suspense>
        {children}
      </main>
      <Footer />
      <AutoRefresh />
      <ServiceWorker />
    </Providers>
  );
}
