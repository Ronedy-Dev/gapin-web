import Link from "next/link";
import { btn, cardBox, chip, h1, Notice } from "@/components/ui";
import { day, equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

const t = equipe.list;
/** Cahier : décision sous 48 h. */
const isLate = (since: string) => Date.now() - Date.parse(since) > 48 * 3_600_000;

export default async function Page() {
  const { supabase, staff } = await requireStaff();
  const allowed = staff.permissions.includes("validate");
  const { data: shops, error } = allowed
    ? await supabase
        .from("sellers")
        .select("id, shop_name, country_code, updated_at, markets(name)")
        .eq("status", "pending")
        .is("deleted_at", null)
        .in(
          "country_code",
          staff.countries.map((c) => c.code),
        )
        .order("updated_at")
        .limit(100)
    : { data: [], error: null };
  if (error) throw new Error("queue_unavailable");
  return (
    <div className="flex flex-col gap-4">
      <h1 className={h1}>
        {equipe.queue}
        {shops.length > 0 && ` (${shops.length})`}
      </h1>
      {!shops.length ? (
        <Notice>{allowed ? t.empty : t.none}</Notice>
      ) : (
        <ul className="flex flex-col gap-3">
          {shops.map((s) => (
            <li key={s.id} className={`${cardBox} flex flex-wrap items-center justify-between gap-3 p-4`}>
              <div className="flex flex-col gap-1">
                <p className="font-titre font-semibold">{s.shop_name}</p>
                <p className="text-sm text-ardoise">
                  {staff.countries.find((c) => c.code === s.country_code)?.name} · {s.markets?.name ?? t.noMarket}
                </p>
                <p className="text-sm text-ardoise">{t.since(day(s.updated_at))}</p>
                {isLate(s.updated_at) && (
                  <p className={`${chip} self-start bg-alerte text-white`}>{t.late}</p>
                )}
              </div>
              <Link href={`/equipe/boutiques/${s.id}`} prefetch={false} className={btn.navy}>
                {t.open}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
