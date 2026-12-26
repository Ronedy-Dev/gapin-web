import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { cardBox, chip, h1, h2, textLink } from "@/components/ui";
import { day, equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

const t = equipe.stats;
const PERIODS = [7, 30, 90];
const counts = z.record(z.string(), z.number());
const dashboard = z.object({
  clients: z.number(),
  new_clients: z.number(),
  sellers: counts,
  reports_open: z.number(),
  contacts_per_day: counts,
  top_sellers: z.array(z.object({ id: z.string(), shop_name: z.string(), contacts: z.number() })),
  empty_searches: z.array(z.object({ query: z.string(), times: z.number() })),
});

export default async function Page({ searchParams }: PageProps<"/equipe/statistiques">) {
  const { supabase, staff } = await requireStaff();
  if (!["dashboard", "stats"].some((p) => staff.permissions.includes(p))) notFound();
  const query = await searchParams;
  const days = PERIODS.find((d) => String(d) === query.jours) ?? 30;
  const country = staff.countries.find((c) => c.code === query.pays)?.code;
  const { data, error } = await supabase.rpc("dashboard", { p_country: (country ?? null) as string, p_days: days });
  if (error) throw new Error("stats_unavailable");
  const stats = dashboard.parse(data);
  const perDay = Object.entries(stats.contacts_per_day).sort(([a], [b]) => b.localeCompare(a));
  const highest = Math.max(1, ...perDay.map(([, n]) => n));
  const contacts = perDay.reduce((sum, [, n]) => sum + n, 0);
  const to = (jours: number, pays = country) => `/equipe/statistiques?jours=${jours}${pays ? `&pays=${pays}` : ""}`;
  const choice = (href: string, text: string, current: boolean) => (
    <Link
      key={href}
      href={href}
      prefetch={false}
      aria-current={current ? "true" : undefined}
      className={`${chip} ${current ? "bg-bleu text-white" : "bg-brume"}`}
    >
      {text}
    </Link>
  );
  return (
    <div className="flex flex-col gap-6">
      <h1 className={h1}>{t.title}</h1>
      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((d) => choice(to(d), t.period(d), d === days))}
        {staff.countries.length > 1 && (
          <>
            {choice(to(days, ""), t.allCountries, !country)}
            {staff.countries.map((c) => choice(to(days, c.code), c.name, c.code === country))}
          </>
        )}
      </div>
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
        {[
          [t.clients, stats.clients],
          [t.newClients(days), stats.new_clients],
          [t.contacts(days), contacts],
          [t.reports, stats.reports_open],
          ...Object.entries(t.shops).map(([status, text]) => [text, stats.sellers[status] ?? 0] as const),
        ].map(([text, n]) => (
          <div key={text} className={`${cardBox} flex flex-col p-4`}>
            <dt className="text-sm text-ardoise">{text}</dt>
            <dd className="font-titre text-2xl font-bold">{n}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className={h2}>{t.perDay}</h2>
        {!perDay.length && <p className="text-ardoise">{t.none}</p>}
        <ul className="flex max-w-[620px] flex-col gap-1 text-sm">
          {perDay.map(([date, n]) => (
            <li key={date} className="grid grid-cols-[9.5rem_1fr_3rem] items-center gap-3">
              <span>{day(date)}</span>
              {/* Pas de style en ligne : la règle de sécurité du back-office l'interdit */}
              <meter value={n} min={0} max={highest} className="h-4 w-full" aria-label={day(date)} />
              <span className="text-right font-semibold">{n}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className={h2}>{t.top}</h2>
        {!stats.top_sellers.length && <p className="text-ardoise">{t.none}</p>}
        <ol className="flex flex-col gap-1">
          {stats.top_sellers.map((s) => (
            <li key={s.id}>
              <Link href={`/equipe/boutiques/${s.id}`} prefetch={false} className={textLink}>
                {s.shop_name}
              </Link>{" "}
              · {t.times(s.contacts)}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2 className={h2}>{t.emptySearches}</h2>
        <p className="mb-2 text-sm text-ardoise">{t.emptyHelp}</p>
        {!stats.empty_searches.length && <p className="text-ardoise">{t.none}</p>}
        <ul className="flex flex-col gap-1">
          {stats.empty_searches.map((s) => (
            <li key={s.query}>
              <span className="break-all">« {s.query} »</span> · {s.times}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
