import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { currencyName } from "@/lib/format";
import { AccountButton } from "./account-button";
import { CountryMenu } from "./country-menu";
import { Globe, Loupe } from "./icons";
import { Logo } from "./ui";

const pillButton =
  "flex h-11 items-center gap-2 rounded-full border border-trait bg-white px-3.5 text-sm font-medium text-bleu";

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

export function Header() {
  return (
    <header className="border-b border-brume bg-white px-5 py-3.5">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-3">
        <Link href="/" aria-label={t.header.logo}>
          <Logo width={116} height={38} />
        </Link>
        <Suspense
          fallback={
            <span className={pillButton}>
              <Globe size={16} />
              <span className="w-12" />
            </span>
          }
        >
          <Countries />
        </Suspense>
        <Form action="/recherche" role="search" className="order-5 flex min-w-0 flex-[1_1_300px]">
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
            className="h-[46px] min-w-0 flex-1 rounded-l-full border border-r-0 border-trait px-[18px] text-base text-bleu sm:text-[15px]"
          />
          <button
            aria-label={t.header.search}
            className="flex h-[46px] w-[54px] items-center justify-center rounded-r-full bg-action text-white"
          >
            <Loupe size={20} />
          </button>
        </Form>
        <div className="order-4 ml-auto flex gap-2.5">
          <Link
            href="/vendre"
            className="flex h-11 items-center rounded-full border-2 border-bleu px-4 font-titre text-sm font-semibold"
          >
            {t.header.sell}
          </Link>
          <Suspense
            fallback={<span className="flex h-11 items-center px-3 text-sm font-medium">{t.header.login}</span>}
          >
            <AccountButton />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto bg-bleu px-5 py-7 text-brume">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-4 text-[13px] leading-[1.6]">
        <div>
          <Logo white width={92} height={30} />
          <div>{t.footer.tagline}</div>
        </div>
        <nav aria-label="Informations">
          <Link href="/infos/aide" className="hover:underline">
            {t.footer.help}
          </Link>
          {" · "}
          <Link href="/infos/conditions" className="hover:underline">
            {t.footer.terms}
          </Link>
          {" · "}
          <Link href="/infos/confidentialite" className="hover:underline">
            {t.footer.privacy}
          </Link>
        </nav>
        <div>{t.footer.idea}</div>
      </div>
    </footer>
  );
}
