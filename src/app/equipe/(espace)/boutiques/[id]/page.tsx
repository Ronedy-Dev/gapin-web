import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { DecisionForm } from "@/components/equipe/decision-form";
import { CloseShopForm, SanctionForm } from "@/components/equipe/moderation-forms";
import { btn, chip, h1, h2, Notice, textLink } from "@/components/ui";
import { day, equipe } from "@/i18n/equipe";
import { staffLocation } from "@/server/location";
import { identityDetails, sellerCard } from "@/server/review";
import { requireStaff } from "@/server/staff";

const t = equipe.card;

function Info({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-ardoise">{name}</dt>
      <dd className="font-semibold break-words">{children}</dd>
    </div>
  );
}

export default async function Page({ params, searchParams }: PageProps<"/equipe/boutiques/[id]">) {
  const { supabase, staff } = await requireStaff();
  const { id } = await params;
  const shop = await sellerCard(supabase, id);
  if (!shop) notFound();
  const can = (p: string) => staff.permissions.includes(p);
  const query = await searchParams;
  // La pièce n'est déchiffrée que sur demande : chaque affichage laisse une trace
  const shown = query.piece === "1" && can("ids") && shop.identity;
  const identity = shown ? await identityDetails(supabase, id) : null;
  const location = query.lieu === "1" && can("validate") ? await staffLocation(supabase, id) : null;
  const market = shop.market_id
    ? (await supabase.from("markets").select("name").eq("id", shop.market_id).maybeSingle()).data?.name
    : null;
  return (
    <div className="flex flex-col gap-6">
      {/* Pièce ou adresse affichées : chaque relecture laisserait une trace de plus, on ne relit pas */}
      <AutoRefresh url={`/equipe/etat?boutique=${id}`} unlessUrl="[?&](piece|lieu)=1" />
      <Link href="/equipe" prefetch={false} className={`self-start text-sm ${textLink}`}>
        ← {t.back}
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className={h1}>{shop.shop_name}</h1>
        <span className={`${chip} bg-brume`}>{shop.deleted_at ? equipe.close.closed : t.status[shop.status]}</span>
      </div>
      {shop.phone_verified === false && <Notice>{t.testShop}</Notice>}
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
        <Info name={t.country}>{staff.countries.find((c) => c.code === shop.country_code)?.name}</Info>
        <Info name={t.market}>{market ?? equipe.list.noMarket}</Info>
        {shop.stall_location && <Info name={t.stall}>{shop.stall_location}</Info>}
        <Info name={t.created}>{day(shop.created_at)}</Info>
        {shop.rejection_reason && <Info name={t.reason}>{shop.rejection_reason}</Info>}
      </dl>

      {can("validate") && (
        <section>
          <h2 className={h2}>{t.location}</h2>
          {location ? (
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
              <Info name={t.address}>{location.address || t.none}</Info>
              <Info name={t.position}>
                {location.position ? (
                  <>
                    {location.position}{" "}
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${location.position.split(",")[0]}&mlon=${location.position.split(",")[1]}#map=18/${location.position.replace(",", "/")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={textLink}
                    >
                      {t.map}
                    </a>
                  </>
                ) : (
                  t.none
                )}
              </Info>
            </dl>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <Link href={`/equipe/boutiques/${id}?lieu=1`} prefetch={false} className={btn.outline}>
                {t.showLocation}
              </Link>
              <p className="text-sm text-ardoise">{t.traced}</p>
            </div>
          )}
        </section>
      )}

      <section>
        <h2 className={h2}>{t.identity}</h2>
        {!shop.identity ? (
          <Notice>{t.noIdentity}</Notice>
        ) : (
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
              <Info name={t.identity}>{t.types[shop.identity.type] ?? shop.identity.type}</Info>
              <Info name={t.expiry}>{shop.identity.expiry ? day(shop.identity.expiry) : t.noExpiry}</Info>
              {identity && <Info name={t.number}>{identity.number}</Info>}
              {identity && <Info name={t.whatsapp}>{identity.whatsapp ?? t.none}</Info>}
            </dl>
            {identity ? (
              <>
                <p className="leading-normal text-ardoise">{t.check}</p>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3">
                  {identity.sides.map((side) => (
                    <figure key={side} className="flex flex-col gap-1.5">
                      <a href={`/equipe/pieces/${id}/${side}`} target="_blank" rel="noopener">
                        {/* eslint-disable-next-line @next/next/no-img-element -- jamais d'optimiseur ni de cache */}
                        <img
                          src={`/equipe/pieces/${id}/${side}`}
                          alt={t.sides[side]}
                          className="aspect-[4/3] w-full rounded-xl bg-photo object-contain"
                        />
                      </a>
                      <figcaption className="text-sm font-semibold">{t.sides[side]}</figcaption>
                    </figure>
                  ))}
                </div>
              </>
            ) : (
              can("ids") && (
                <div className="flex flex-col items-start gap-2">
                  <Link href={`/equipe/boutiques/${id}?piece=1`} prefetch={false} className={btn.outline}>
                    {t.show}
                  </Link>
                  <p className="text-sm text-ardoise">{t.traced}</p>
                </div>
              )
            )}
          </div>
        )}
      </section>

      {!shop.deleted_at && shop.status === "pending" && can("validate") && (
        <section>
          <h2 className={h2}>{equipe.decision.title}</h2>
          <DecisionForm seller={id} seen={shop.updated_at} canApprove={identity !== null} />
        </section>
      )}

      {!shop.deleted_at && (can("suspend") || can("reports") || (can("validate") && shop.status === "verified")) && (
        <section>
          <h2 className={h2}>{equipe.moderation.section}</h2>
          {shop.reports_open > 0 && can("reports") && (
            <Link href="/equipe/signalements" prefetch={false} className={`mb-3 block text-sm ${textLink}`}>
              {equipe.moderation.openReports(shop.reports_open)}
            </Link>
          )}
          <SanctionForm seller={id} status={shop.status} can={staff.permissions} />
        </section>
      )}

      {can("del") && !shop.deleted_at && (
        <details>
          <summary className={`${h2} cursor-pointer`}>{equipe.close.title}</summary>
          <CloseShopForm seller={id} name={shop.shop_name} />
        </details>
      )}

      {shop.history.length > 0 && (
        <section>
          <h2 className={h2}>{t.history}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {shop.history.map((h) => (
              <li key={h.at}>
                <strong>{t.actions[h.action] ?? h.action}</strong> · {day(h.at)}
                {h.by && ` · ${h.by}`}
                {h.reason && ` · ${h.reason}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
