import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { currencyName } from "@/lib/format";
import { getSession } from "@/server/session";
import { AccountButton } from "./account-button";
import { CountryMenu } from "./country-menu";
import { Globe, Loupe } from "./icons";
import { LogoutButton } from "./space";
import { SwitchSpace } from "./switch-space";
import { chip, Logo } from "./ui";
import { UnreadBadge } from "./unread-badge";

const pillButton =
  "flex h-11 items-center justify-center gap-1.5 rounded-full border border-trait bg-white text-sm font-medium text-bleu max-lg:w-[76px] lg:px-3.5";

async function Countries() {
  const { country, all } = await currentCountry();
  return (
    <CountryMenu
      className={pillButton}
      current={country}
      countries={all.map((c) => ({ code: c.code, name: c.name, label: `${c.name} · ${currencyName(c.currency)}` }))}
    />
  );
}

/** Toujours visible en haut, à hauteur constante (--entete). Deux rangées sur téléphone, une à partir de 1024 px. */
export function Header() {
  return (
    /* Tant que l’espace n’est pas connu : ni « Vendre » ni compte, pour qu’un vendeur ne les voie jamais */
    <Suspense fallback={<ClientHeader shell />}>
      <BySpace />
    </Suspense>
  );
}

const bar =
  "sticky top-0 z-10 h-(--entete) border-b border-brume bg-white px-3 sm:px-5 [@media(max-height:500px)]:static";

/** Connecté comme vendeur : rien que la gestion de la boutique, et les deux sorties. */
async function BySpace() {
  const session = await getSession();
  if (session?.space !== "seller") return <ClientHeader owner={!!session?.shop} />;
  const link = "flex h-11 items-center px-1.5 text-sm font-medium whitespace-nowrap lg:px-3";
  return (
    <header className={bar}>
      <div className="mx-auto flex h-full max-w-[1200px] flex-wrap content-center items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2.5">
          <Link href="/ma-boutique" aria-label={t.header.logo} className="flex-none">
            <Logo width={120} height={39} />
          </Link>
          <span className={`${chip} bg-menthe text-sapin`}>{t.header.sellerSpace}</span>
        </div>
        <nav aria-label={t.header.sellerSpace} className="flex items-center gap-1 max-sm:w-full lg:gap-2.5">
          <Link href="/ma-boutique" className={link}>
            {t.header.myShop}
            <UnreadBadge count={session.unread.seller} />
          </Link>
          <SwitchSpace to="client" className={link} />
          <LogoutButton className={link} />
        </nav>
      </div>
    </header>
  );
}

function ClientHeader({ shell, owner }: { shell?: boolean; owner?: boolean }) {
  return (
    <header className={bar}>
      <div className="relative mx-auto flex h-full max-w-[1200px] flex-wrap content-center items-center gap-x-2 gap-y-1 lg:flex-nowrap lg:gap-x-4">
        <Link href="/" aria-label={t.header.logo} className="order-1 flex-none">
          <Logo width={120} height={39} />
        </Link>
        <div className="order-4 flex-none lg:order-2">
          <Suspense
            fallback={
              <span className={pillButton}>
                <Globe size={16} />
                <span className="w-6 lg:w-12" />
              </span>
            }
          >
            <Countries />
          </Suspense>
        </div>
        {/* Passage à la deuxième rangée sur téléphone et tablette */}
        <span aria-hidden="true" className="order-3 basis-full lg:hidden" />
        <Form
          action="/recherche"
          role="search"
          className="order-5 flex min-w-0 flex-[1_1_calc(100%-84px)] lg:order-3 lg:flex-1"
        >
          <label htmlFor="q" className="sr-only">
            {t.header.searchLabel}
          </label>
          <input
            id="q"
            name="q"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            required
            maxLength={80}
            placeholder={t.header.searchHint}
            className="h-11 min-w-0 flex-1 rounded-l-full border border-r-0 border-trait px-4 text-base text-ellipsis text-bleu sm:text-[15px]"
          />
          <button
            aria-label={t.header.search}
            className="flex h-11 w-[54px] flex-none items-center justify-center rounded-r-full bg-action text-white"
          >
            <Loupe size={20} />
          </button>
        </Form>
        <div className="order-2 ml-auto flex flex-none items-center gap-1 lg:order-4 lg:ml-0 lg:gap-2.5">
          {!shell && (
            <>
              {owner ? (
                <SwitchSpace
                  to="seller"
                  className="flex h-11 items-center rounded-full border-2 border-bleu px-3 font-titre text-sm font-semibold lg:px-4"
                />
              ) : (
                <Link
                  href="/vendre"
                  className="flex h-11 items-center rounded-full border-2 border-bleu px-3 font-titre text-sm font-semibold lg:px-4"
                >
                  <span className="lg:hidden">{t.header.sellShort}</span>
                  <span className="max-lg:hidden">{t.header.sell}</span>
                </Link>
              )}
              <Suspense
                fallback={
                  <span className="flex h-11 items-center px-1.5 text-sm font-medium lg:px-3">
                    {t.header.loginShort}
                  </span>
                }
              >
                <AccountButton />
              </Suspense>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
