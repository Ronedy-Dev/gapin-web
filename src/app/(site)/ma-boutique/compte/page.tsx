import type { Metadata } from "next";
import { AccountData, LanguageField, Phone } from "@/components/account";
import { SellerPage } from "@/components/seller-pages";
import { t } from "@/i18n";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Compte – Gapin", robots: { index: false } };

async function Account() {
  const session = await getSession();
  return (
    <div className="flex max-w-[520px] flex-col gap-4">
      <p className="break-words text-ardoise">{t.space.as(session?.name ?? "", session?.login ?? "")}</p>
      <LanguageField />
      <Phone login={session?.login ?? null} />
      <AccountData />
    </div>
  );
}

export default function Page() {
  return <SellerPage title={t.seller.tabs.account} tab="account" render={() => <Account />} />;
}
