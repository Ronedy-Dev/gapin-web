import Link from "next/link";
import { Suspense } from "react";
import { CardsSkeleton, ProductCard, SellerCard } from "@/components/cards";
import { ClosedCountry } from "@/components/closed-country";
import { InstallCard } from "@/components/install-app";
import { cardBox, h2, Notice, productGrid, shopGrid } from "@/components/ui";
import { t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { inCountry } from "@/lib/format";
import { categories, home } from "@/server/catalog";

async function Content() {
  const { country, open } = await currentCountry();
  if (country.status !== "open") return <ClosedCountry country={country} open={open} />;
  const [cats, { featured, latest, markets }] = await Promise.all([categories(), home(country.code)]);
  return (
    <>
      <InstallCard />
      <section className="pt-8 pb-2">
        <p className="mb-2 text-sm font-semibold text-ardoise">{t.slogan}</p>
        <h1 className="font-titre text-[clamp(28px,4vw,42px)] leading-[1.15] font-bold">
          {t.homePage.title(inCountry(country.code, country.name))}
        </h1>
        <p className="mt-3 max-w-[560px] leading-normal text-ardoise">{t.homePage.intro}</p>
      </section>
      <section aria-labelledby="cat" className="py-5">
        <h2 id="cat" className={h2}>
          {t.homePage.categories}
        </h2>
        <ul className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pt-1 pb-1.5">
          {cats.map((c) => (
            <li key={c.id} className="flex-none">
              <Link
                href={`/recherche?categorie=${c.slug}`}
                className="flex h-[46px] items-center rounded-full border border-brume bg-nuage px-4 text-sm font-medium transition-colors hover:border-action"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {featured.length > 0 && (
        <section aria-labelledby="une" className="py-3">
          <h2 id="une" className={h2}>
            {t.homePage.featured}
          </h2>
          <div className={shopGrid}>
            {featured.map((s) => (
              <SellerCard key={s.id} s={s} featured />
            ))}
          </div>
        </section>
      )}
      <section aria-labelledby="new" className="py-6">
        <h2 id="new" className={h2}>
          {t.homePage.latest}
        </h2>
        {latest.length ? (
          <div className={productGrid}>
            {latest.map((p, i) => (
              <ProductCard key={p.id} p={p} index={i} note={[p.market, country.name].filter(Boolean).join(" · ")} />
            ))}
          </div>
        ) : (
          <Notice>{t.homePage.empty}</Notice>
        )}
      </section>
      <section aria-labelledby="mk" className="py-3">
        <h2 id="mk" className={h2}>
          {t.homePage.markets}
        </h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
          {markets.map((m) => (
            <Link key={m.id} href={`/recherche?marche=${m.slug}`} className={`${cardBox} flex flex-col gap-1 p-4`}>
              <span className="font-titre text-base font-semibold">{m.name}</span>
              <span className="text-[13px] text-ardoise">
                {m.city} · {t.homePage.sellers(m.sellers)}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="pt-8">
          <p className="mb-2 text-sm font-semibold text-ardoise">{t.slogan}</p>
          <span className="attente mb-8 block h-24 max-w-xl rounded-2xl" />
          <CardsSkeleton />
        </div>
      }
    >
      <Content />
    </Suspense>
  );
}
