import type { Metadata } from "next";
import { IdentityForm } from "@/components/identity-form";
import { SellerPage } from "@/components/seller-pages";
import { Notice } from "@/components/ui";
import { t } from "@/i18n";
import { identityOpen } from "@/server/identity";

export const metadata: Metadata = { title: "Vérification – Gapin", robots: { index: false } };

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
          ) : !identityOpen() ? (
            <Notice>{v.closed}</Notice>
          ) : (
            <>
              <p className="leading-normal text-ardoise">{v.intro}</p>
              {shop.rejectionReason && <Notice>{t.seller.reason(shop.rejectionReason)}</Notice>}
              <IdentityForm types={shop.country.accepted_id_types} />
            </>
          )}
        </div>
      )}
    />
  );
}
