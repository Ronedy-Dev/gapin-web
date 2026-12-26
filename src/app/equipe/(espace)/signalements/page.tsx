import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ReportForm } from "@/components/equipe/moderation-forms";
import { cardBox, chip, h1, Notice, textLink } from "@/components/ui";
import { day, equipe } from "@/i18n/equipe";
import { photoUrl, THUMB } from "@/lib/photos";
import { reportQueue } from "@/server/reports";
import { requireStaff } from "@/server/staff";

const t = equipe.moderation;

export default async function Page() {
  const { supabase, staff } = await requireStaff();
  if (!staff.permissions.includes("reports")) notFound();
  const groups = await reportQueue(
    supabase,
    staff.countries.map((c) => c.code),
  );
  return (
    <div className="flex flex-col gap-4">
      <AutoRefresh url="/equipe/etat" />
      <h1 className={h1}>
        {t.title}
        {groups.length > 0 && ` (${groups.length})`}
      </h1>
      {!groups.length && <Notice>{t.empty}</Notice>}
      {groups.map((g) => {
        const removed = g.product?.status === "removed" || g.review?.status === "hidden";
        return (
          <section key={`${g.type}:${g.target}`} className={`${cardBox} flex flex-col gap-3 p-4`}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-titre font-semibold">
                {t.types[g.type]} · {g.product?.title ?? g.shop?.name ?? t.gone}
              </h2>
              <span className={`${chip} ${g.severity === 3 ? "bg-alerte text-white" : "bg-brume"}`}>
                {t.severity[g.severity]} · {t.count(g.reports.length)}
              </span>
              {removed && <span className={`${chip} bg-brume`}>{t.removed}</span>}
            </div>
            {g.shop && (
              <Link
                href={`/equipe/boutiques/${g.shop.id}`}
                prefetch={false}
                className={`self-start text-sm ${textLink}`}
              >
                {t.openShop(g.shop.name)}
              </Link>
            )}
            {g.product?.image && (
              // eslint-disable-next-line @next/next/no-img-element -- photo contrôlée à chaque envoi, sans optimiseur
              <img
                src={photoUrl(g.product.image, THUMB, "/equipe/photos")}
                alt={g.product.title}
                className="size-32 rounded-xl object-cover"
              />
            )}
            {g.review && (
              <p className="rounded-xl bg-nuage p-3">
                {t.rating(g.review.rating)} {g.review.comment}
              </p>
            )}
            <ul className="flex flex-col gap-1 text-sm">
              {g.reports.map((r) => (
                <li key={r.id}>
                  <strong>{r.reason}</strong> · {day(r.at)}
                  {r.comment && ` · ${r.comment}`}
                </li>
              ))}
            </ul>
            <ReportForm type={g.type} target={g.target} upto={g.upto} removed={removed} />
          </section>
        );
      })}
    </div>
  );
}
