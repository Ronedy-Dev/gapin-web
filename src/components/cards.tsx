import Link from "next/link";
import { t } from "@/i18n";
import { initials, price, rating } from "@/lib/format";
import type { Card, ShopCard } from "@/server/catalog";
import { Photo } from "./photo";
import { cardBox, chip } from "./ui";

const SIZES = "(max-width: 400px) 50vw, 220px";

export function ProductCard({
  p,
  index,
  note,
  wide,
  href,
}: {
  p: Card;
  index: number;
  note?: string;
  wide?: boolean;
  href?: string | false;
}) {
  return (
    <Link href={href || `/p/${p.id}`} className={`${cardBox} flex flex-col overflow-hidden`}>
      <Photo
        image={p.image}
        alt=""
        sizes={SIZES}
        index={index}
        icon={wide ? 0 : 40}
        className={wide ? "aspect-4/3" : "aspect-square"}
      />
      <span className="flex flex-col gap-1 px-3 pt-2.5 pb-3.5">
        <span className="text-sm leading-[1.3] font-medium">{p.title}</span>
        <span className="font-titre text-base font-bold tabular-nums">{price(p.price, p.currency)}</span>
        {note && <span className="text-xs text-ardoise">{note}</span>}
      </span>
    </Link>
  );
}

export function Avatar({ name, className }: { name: string; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full bg-brume font-titre font-bold ${className}`}
    >
      {initials(name)}
    </span>
  );
}

export function SellerCard({ s, featured }: { s: ShopCard; featured?: boolean }) {
  return (
    <Link href={`/b/${s.slug}`} className={`${cardBox} flex flex-col gap-2.5 p-4`}>
      <span className="flex items-center gap-3">
        <Avatar name={s.name} className={featured ? "size-[52px] text-lg" : "size-12 text-base"} />
        <span>
          <span className="block font-titre text-[15px] font-semibold">{s.name}</span>
          <span className="text-[13px] text-ardoise">
            {[s.market, t.shop.products(s.products)].filter(Boolean).join(" · ")}
          </span>
        </span>
      </span>
      {featured && (
        <span className="flex flex-wrap gap-1.5">
          <span className={`${chip} border border-orange`}>{t.shop.featured}</span>
          <span className={`${chip} bg-menthe text-sapin`}>{t.shop.verified}</span>
          {s.ratings > 0 && <span className={`${chip} bg-nuage`}>★ {rating(s.rating)}</span>}
        </span>
      )}
    </Link>
  );
}

/** Place réservée pendant le chargement : la page ne saute pas. */
export function CardsSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div role="status" aria-label={t.loading} className="grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-3.5">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="attente aspect-[165/245] rounded-2xl" />
      ))}
    </div>
  );
}
