import Link from "next/link";
import { t } from "@/i18n";
import { myShop, type MyShop } from "@/server/my-shop";
import { Suspense } from "react";
import { SELLER_KINDS } from "@/lib/space";
import { createClient } from "@/lib/supabase/server";
import { identityOpen } from "@/server/identity";
import { isTestAccount } from "@/server/test-account";
import { AutoRefresh } from "./auto-refresh";
import { btn, Crumbs, h1, input, label, Notice } from "./ui";

export const field = `${label} flex flex-col gap-1.5`;
export const hint = "text-sm font-normal text-ardoise";

type Tab = keyof typeof t.seller.tabs;
const TABS: Record<Tab, string> = {
  home: "/ma-boutique",
  products: "/ma-boutique/produits",
  reviews: "/ma-boutique/avis",
  profile: "/ma-boutique/profil",
  notifications: "/ma-boutique/notifications",
  account: "/ma-boutique/compte",
};

/** Cadre commun des pages « Ma boutique » : fil d'Ariane, rubriques, puis le contenu une fois la boutique lue. */
export function SellerPage({
  title,
  tab,
  render,
}: {
  title: string;
  tab?: Tab;
  render: (shop: MyShop) => React.ReactNode;
}) {
  return (
    <>
      <Crumbs
        current={title}
        items={title === t.seller.title ? undefined : [{ href: "/ma-boutique", name: t.seller.title }]}
      />
      <h1 className={`${h1} mb-4 break-words`}>{title}</h1>
      <Suspense fallback={<span className="attente block h-72 rounded-2xl" />}>
        <Content tab={tab} render={render} />
      </Suspense>
    </>
  );
}

async function Content({ tab, render }: { tab?: Tab; render: (shop: MyShop) => React.ReactNode }) {
  const shop = await myShop();
  const live = <AutoRefresh url="/api/me/state" />; // décisions de l'équipe, nouveaux avis, abonnés
  // Le compte (données, déconnexion) reste accessible quand la boutique est suspendue
  if (shop.blocked && tab !== "account")
    return (
      <>
        {live}
        <Notice>
          <p>{t.seller.statuses.suspended.text}</p>
        </Notice>
      </>
    );
  const unread = await (
    await createClient()
  )
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .in("kind", [...SELLER_KINDS, "message"])
    .is("read_at", null);
  return (
    <>
      {live}
      <nav
        aria-label={t.space.tabsLabel}
        className="-mx-5 mb-5 flex gap-1.5 overflow-x-auto border-b border-brume px-5 pt-1"
      >
        {(Object.keys(TABS) as Tab[]).map((x) => (
          <Link
            key={x}
            href={TABS[x]}
            aria-current={x === tab ? "page" : undefined}
            className="flex h-[46px] flex-none items-center border-b-3 border-transparent px-3.5 text-[15px] font-medium aria-[current=page]:border-action aria-[current=page]:font-semibold"
          >
            {t.seller.tabs[x]}
            {x === "notifications" && !!unread.count && <span className="ml-1 text-ardoise">({unread.count})</span>}
          </Link>
        ))}
      </nav>
      {render(shop as MyShop)}
    </>
  );
}

/** Pourquoi la boutique n'est pas visible, et le bouton de l'étape suivante quand elle est faisable. */
export async function NextStep({ shop }: { shop: MyShop }) {
  const toSend = shop.status === "draft" || shop.status === "rejected";
  const open = toSend && (identityOpen() || (await isTestAccount()));
  return (
    <>
      <p>{toSend && !open ? t.seller.verification.closed : t.seller.statuses[shop.status].text}</p>
      {open && (
        <Link href="/ma-boutique/verification" className={btn.green}>
          {t.seller.verify}
        </Link>
      )}
    </>
  );
}

export function CategorySelect({
  categories,
  value,
}: {
  categories: { id: string; name: string }[];
  value?: string | null;
}) {
  return (
    <label className={field}>
      {t.seller.category}
      <select name="categoryId" required defaultValue={value ?? ""} className={input}>
        <option value="" disabled>
          {t.seller.chooseCategory}
        </option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
