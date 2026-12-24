import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { chooseCountry } from "@/app/actions/client";
import { CardsSkeleton, ProductCard, SellerCard } from "@/components/cards";
import { AddPhone } from "@/components/add-phone";
import { MarkRead } from "@/components/mark-read";
import { AccountExit, RateButton } from "@/components/space";
import { btn, Crumbs, h1, input, label, Notice, productGrid, shopGrid, textLink } from "@/components/ui";
import { LANGUAGES, t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { shortDate } from "@/lib/format";
import { platformStatus } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { cardsOf, shopCardsOf } from "@/server/catalog";
import { phoneStep } from "@/server/phone-pending";
import { getSession, type Session } from "@/server/session";

export const metadata: Metadata = { title: "Mon espace – Gapin" };

const TABS = ["favoris", "suivis", "contacts", "avis", "notifications", "reglages"] as const;
type Tab = (typeof TABS)[number];

async function Space({ searchParams }: Pick<PageProps<"/mon-espace">, "searchParams">) {
  const session = await getSession();
  if (!session?.has_profile) redirect("/connexion");
  const asked = (await searchParams).rubrique;
  const tab: Tab = TABS.find((x) => x === asked) ?? "favoris";
  const supabase = await createClient();
  const [{ data, error }, notifications] = await Promise.all([
    supabase.rpc("my_contacts"),
    supabase
      .from("notifications")
      .select("id, kind, title, body, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (error || notifications.error) throw new Error("space_unavailable");
  const unread = notifications.data.filter((n) => !n.read_at).length;
  const reviews = data.filter((c) => c.rating);
  const counts: Record<Tab, number | null> = {
    favoris: session.favorites.length,
    suivis: session.follows.length,
    contacts: data.length,
    avis: reviews.length,
    notifications: unread || null,
    reglages: null,
  };
  return (
    <>
      <h1 className={`${h1} mb-1`}>{t.space.title}</h1>
      <p className="mb-[18px] break-words text-ardoise">{t.space.as(session.name ?? "", session.login ?? "")}</p>
      <ShopBanner shop={session.shop} />
      <nav
        aria-label={t.space.tabsLabel}
        className="-mx-5 mb-5 flex gap-1.5 overflow-x-auto border-b border-brume px-5 pt-1"
      >
        {TABS.map((x) => (
          <Link
            key={x}
            href={x === "favoris" ? "/mon-espace" : `/mon-espace?rubrique=${x}`}
            scroll={false}
            aria-current={x === tab ? "page" : undefined}
            className="flex h-[46px] flex-none items-center gap-1 border-b-3 border-transparent px-3.5 text-[15px] font-medium transition-colors aria-[current=page]:border-action aria-[current=page]:font-semibold"
          >
            {t.space.tabs[x]} {counts[x] !== null && <span className="text-ardoise">({counts[x]})</span>}
          </Link>
        ))}
      </nav>
      {tab === "favoris" && <Favorites ids={session.favorites} />}
      {tab === "suivis" && <Follows ids={session.follows} />}
      {tab === "contacts" &&
        (data.length ? (
          <ul className="flex flex-col divide-y divide-brume overflow-hidden rounded-2xl border border-brume">
            {data.map((c) => (
              <li key={c.product_id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-[1_1_240px]">
                  {c.visible ? (
                    <Link href={`/p/${c.product_id}`} className={`${textLink} text-[15px] font-semibold`}>
                      {c.title}
                    </Link>
                  ) : (
                    <span className="text-[15px] font-semibold">{c.title}</span>
                  )}
                  <div className="text-[13px] text-ardoise">
                    {t.space.contacted(c.shop_name, shortDate(c.contacted_at))}
                  </div>
                </div>
                {c.rating ? (
                  <span className="text-sm font-semibold text-sapin">{t.space.rated(c.rating)}</span>
                ) : c.can_rate ? (
                  <RateButton productId={c.product_id} about={`${c.title} · ${c.shop_name}`} />
                ) : (
                  <span className="text-[13px] text-ardoise">{t.space.rateLater}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty text={t.space.noContacts} />
        ))}
      {tab === "avis" &&
        (reviews.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
            {reviews.map((r) => (
              <article key={r.product_id} className="rounded-2xl bg-nuage p-4 text-sm leading-normal break-words">
                <h2 className="font-semibold">{t.space.stars(r.title, r.rating)}</h2>
                <p className="text-ardoise">{r.shop_name}</p>
                <p>{r.comment || t.space.noComment}</p>
              </article>
            ))}
          </div>
        ) : (
          <Notice>{t.space.noReviews}</Notice>
        ))}
      {tab === "notifications" && <Notifications list={notifications.data} />}
      {tab === "reglages" && <Settings login={session.login} />}
    </>
  );
}

/** Page à ouvrir quand la notification n'en désigne pas. */
const LINKS: Record<string, string> = {
  follower: "/ma-boutique",
  review: "/ma-boutique/avis",
  verification: "/ma-boutique",
  moderation: "/ma-boutique",
};

type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

function Notifications({ list }: { list: Notification[] }) {
  if (!list.length) return <Notice>{t.space.noNotifications}</Notice>;
  return (
    <>
      <MarkRead />
      <ul className="flex flex-col divide-y divide-brume overflow-hidden rounded-2xl border border-brume">
        {list.map((n) => {
          const href = n.link ?? LINKS[n.kind];
          return (
            <li key={n.id} className={`px-4 py-3.5 text-sm leading-normal break-words ${n.read_at ? "" : "bg-menthe"}`}>
              <p className="text-[15px] font-semibold">
                {!n.read_at && <span className="mr-1.5 text-sapin">{t.space.unread} ·</span>}
                {n.title}
              </p>
              {n.body && <p>{n.body}</p>}
              <p className="text-ardoise">
                {shortDate(n.created_at)}
                {href && (
                  <>
                    {" · "}
                    <Link href={href} className={textLink}>
                      {t.space.open}
                    </Link>
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function ShopBanner({ shop }: { shop: Session["shop"] }) {
  const box = "mb-[18px] flex flex-wrap items-center justify-between gap-3 rounded-[14px] px-4 py-3.5 text-[15px]";
  if (!shop)
    return (
      <div className={`${box} bg-nuage`}>
        <span>
          <strong className="font-semibold">{t.space.sellTitle}</strong> {t.space.sellText}
        </span>
        <Link href="/vendre" className={btn.green}>
          {t.space.sell}
        </Link>
      </div>
    );
  return (
    <div className={`${box} bg-menthe`}>
      <span>
        <strong className="font-semibold">{t.space.shopTitle}</strong> {shop.name}
        {shop.status !== "verified" && `, ${t.space.shopHidden}`}
      </span>
      <Link href="/ma-boutique" className={btn.navy}>
        {t.space.manageShop}
      </Link>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <Notice>
      <span>{text}</span>
      <Link href="/" className={btn.outline}>
        {t.space.discover}
      </Link>
    </Notice>
  );
}

async function Favorites({ ids }: { ids: string[] }) {
  const cards = await cardsOf(ids);
  if (!cards.length) return <Empty text={t.space.noFavorites} />;
  return (
    <div className={productGrid}>
      {cards.map((p, i) => (
        <ProductCard key={p.id} p={p} index={i} wide note={[p.shop, p.market].filter(Boolean).join(" · ")} />
      ))}
    </div>
  );
}

async function Follows({ ids }: { ids: string[] }) {
  const shops = await shopCardsOf(ids);
  if (!shops.length) return <Empty text={t.space.noFollows} />;
  return (
    <div className={shopGrid}>
      {shops.map((s) => (
        <SellerCard key={s.id} s={s} />
      ))}
    </div>
  );
}

async function Phone({ login }: { login: string | null }) {
  const channels = (await platformStatus()).code_channels.filter((c) => c !== "email");
  const number = login?.startsWith("+") ? login : null;
  return (
    <section className="flex flex-col gap-3 border-t border-brume pt-4">
      <h2 className="font-titre text-lg font-semibold">{t.phone.title}</h2>
      {number ? (
        <p>{t.phone.current(number)}</p>
      ) : channels.length ? (
        <AddPhone channels={channels} initial={await phoneStep()} />
      ) : (
        <p className="text-sm text-ardoise">{t.phone.soon}</p>
      )}
    </section>
  );
}

async function Settings({ login }: { login: string | null }) {
  const { country, all } = await currentCountry();
  const row = `${label} flex flex-col gap-1.5`;
  return (
    <div className="flex max-w-[520px] flex-col gap-4">
      <form action={chooseCountry} className="flex flex-col items-start gap-4">
        <label className={`${row} w-full`}>
          {t.space.language}
          <select className={input} defaultValue="fr">
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} disabled={!l.open}>
                {l.open ? l.name : t.space.soon(l.name)}
              </option>
            ))}
          </select>
        </label>
        <label className={`${row} w-full`}>
          {t.space.country}
          <select name="country" className={input} defaultValue={country.code}>
            {all.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button className={btn.navy}>{t.space.save}</button>
      </form>
      <Phone login={login} />
      <div className="flex flex-col items-start gap-2.5 border-t border-brume pt-4">
        <a href="/api/moi/export" download className={btn.outline}>
          {t.space.export}
        </a>
        <AccountExit />
      </div>
    </div>
  );
}

export default function Page({ searchParams }: PageProps<"/mon-espace">) {
  return (
    <>
      <Crumbs current={t.space.title} />
      <Suspense fallback={<CardsSkeleton n={4} />}>
        <Space searchParams={searchParams} />
      </Suspense>
    </>
  );
}
