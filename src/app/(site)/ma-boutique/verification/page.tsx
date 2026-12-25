import type { Metadata } from "next";
import { IdentityForm } from "@/components/identity-form";
import { SellerPage } from "@/components/seller-pages";
import { Notice } from "@/components/ui";
import { t } from "@/i18n";
import { platformStatus } from "@/lib/platform";
import { identityOpen } from "@/server/identity";
import { isTestAccount } from "@/server/test-account";
import type { MyShop } from "@/server/my-shop";

export const metadata: Metadata = { title: "Vérification – Gapin", robots: { index: false } };

async function Upload({ shop }: { shop: MyShop }) {
  const v = t.seller.verification;
  const [testing, status] = await Promise.all([isTestAccount(), platformStatus()]);
  if (!testing && !identityOpen()) return <Notice>{v.closed}</Notice>;
  return (
    <>
      <p className="leading-normal text-ardoise">{v.intro}</p>
      {testing && <Notice>{v.testing}</Notice>}
      {shop.rejectionReason && <Notice>{t.seller.reason(shop.rejectionReason)}</Notice>}
      <IdentityForm types={shop.country.accepted_id_types} consentVersion={status.identity_consent_version} />
    </>
  );
}

export default function Page() {
  const v = t.seller.verification;
  return (
    <SellerPage
      title={v.title}
      render={(shop) => (
        <div className="flex max-w-[520px] flex-col gap-4">
          {shop.status !== "draft" && shop.status !== "rejected" ? (
            <Notice>
              <p>{t.seller.statuses[shop.status].text}</p>
              <p>{v.none}</p>
            </Notice>
          ) : (
            <Upload shop={shop} />
          )}
        </div>
      )}
    />
  );
}
