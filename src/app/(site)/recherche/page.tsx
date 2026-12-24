import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { CardsSkeleton, ProductCard } from "@/components/cards";
import { ClosedCountry } from "@/components/closed-country";
import { SortSelect } from "@/components/sort-select";
import { btn, Crumbs, h1, Notice, productGrid } from "@/components/ui";
import { t } from "@/i18n";
import { currentCountry } from "@/lib/country";
import { inCountry, marketTitle } from "@/lib/format";
import { search } from "@/server/catalog";
import { hashOf } from "@/server/fields";
import { clientIp } from "@/server/login";
import { adminClient } from "@/server/supabase-admin";

export const metadata: Metadata = { title: "Recherche – Gapin" };

const slug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9-]+$/);
const params = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  categorie: slug.optional().catch(undefined),
  marche: slug.optional().catch(undefined),
  tri: z.enum(["recent", "price_asc", "price_desc"]).catch("recent"),
  apres: z
    .string()
    .regex(/^[0-9a-f-]{36}_\d{4}-[0-9T:.+-]+_\d*$/)
    .optional()
    .catch(undefined),
});

async function Results({ searchParams }: Pick<PageProps<"/recherche">, "searchParams">) {
  const p = params.parse(await searchParams);
  const { country, open } = await currentCountry();
  if (country.status !== "open") return <ClosedCountry country={country} open={open} />;
  const [id, at, price] = p.apres?.split("_") ?? [];
  const found = await search({
    country: country.code,
    query: p.q || undefined,
    category: p.categorie,
    market: p.marche,
    sort: p.tri,
    after: p.apres ? { id, at, price: price ? Number(price) : null } : undefined,
  });
  if (!found) notFound();
  if (p.q && !p.apres && !p.marche) logSearch(country.code, p.q, found.total);

  // Un marché ouvert depuis l'accueil est le titre ; choisi en filtre, il ne l'est pas
  const byMarket = !p.q && !p.categorie && found.market;
  const title = p.q ? t.results.for(p.q) : (found.category ?? (byMarket ? marketTitle(byMarket) : t.results.all));
  const link = (change: Record<string, string | undefined>) => {
    const next = {
      q: p.q,
      categorie: p.categorie,
      marche: p.marche,
      tri: p.tri === "recent" ? undefined : p.tri,
      ...change,
    };
    return `/recherche?${new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => !!e[1]))}`;
  };
  const last = found.products.at(-1);
  const chip =
    "flex h-10 items-center rounded-full border border-trait px-3.5 text-sm font-medium transition-colors aria-current:border-bleu aria-current:bg-bleu aria-current:text-white";
  return (
    <>
      <Crumbs current={title} />
      <h1 className={`${h1} mb-1 break-words`}>{title}</h1>
      <p className="mb-3.5 text-ardoise">{t.results.count(found.total, inCountry(country.code, country.name))}</p>
      {found.products.length ? (
        <>
          <nav aria-label={t.results.filter} className="mb-[18px] flex flex-wrap items-center gap-2">
            {!byMarket && found.markets.length > 1 && (
              <>
                <Link href={link({ marche: undefined })} aria-current={p.marche ? undefined : "true"} className={chip}>
                  {t.results.allMarkets}
                </Link>
                {found.markets.map((m) => (
                  <Link
                    key={m.slug}
                    href={link({ marche: m.slug })}
                    aria-current={p.marche === m.slug ? "true" : undefined}
                    className={chip}
                  >
                    {m.name}
                  </Link>
                ))}
              </>
            )}
            <SortSelect
              value={p.tri}
              links={{
                recent: link({ tri: undefined }),
                price_asc: link({ tri: "price_asc" }),
                price_desc: link({ tri: "price_desc" }),
              }}
            />
          </nav>
          <div className={productGrid}>
            {found.products.map((c, i) => (
              <ProductCard
                key={c.id}
                p={c}
                index={i}
                note={[c.shop, c.market, country.name].filter(Boolean).join(" · ")}
              />
            ))}
          </div>
          {found.more && last && (
            <p className="mt-6 text-center">
              <Link href={link({ apres: `${last.id}_${last.createdAt}_${last.price ?? ""}` })} className={btn.outline}>
                {t.results.more}
              </Link>
            </p>
          )}
        </>
      ) : (
        <Notice>{t.results.none}</Notice>
      )}
    </>
  );
}

/** Les recherches sans résultat disent quels vendeurs recruter. Aucun lien avec le visiteur n'est gardé. */
function logSearch(country: string, query: string, total: number) {
  after(async () => {
    const ip = await clientIp();
    await adminClient().rpc("log_search", {
      p_country: country,
      p_query: query,
      p_results: total,
      p_ip_hash: ip ? hashOf("ip", ip).toString("hex") : "sans-adresse",
    });
  });
}

export default function Page({ searchParams }: PageProps<"/recherche">) {
  return (
    <Suspense
      fallback={
        <div className="pt-12">
          <span className="attente mb-6 block h-10 max-w-md rounded-xl" />
          <CardsSkeleton />
        </div>
      }
    >
      <Results searchParams={searchParams} />
    </Suspense>
  );
}
