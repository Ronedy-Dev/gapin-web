import Image from "next/image";
import Link from "next/link";
import { t } from "@/i18n";

const pill = "inline-flex items-center justify-center rounded-full font-titre transition-[filter] hover:brightness-95 ";
/** Boutons des maquettes : hauteurs 44, 50 et 56 px. */
export const btn = {
  contact: `${pill} h-14 gap-2.5 bg-action px-5 text-[19px] font-bold text-white disabled:opacity-60`,
  primary: `${pill} h-[50px] w-full bg-bleu px-5 text-base font-semibold text-white disabled:opacity-60`,
  outline: `${pill} h-11 border-2 border-bleu bg-white px-[18px] text-sm font-semibold text-bleu disabled:opacity-60`,
  green: `${pill} h-11 bg-action px-[18px] text-sm font-semibold text-white`,
  navy: `${pill} h-11 bg-bleu px-[18px] text-sm font-semibold text-white`,
  danger: `${pill} h-11 border-2 border-alerte bg-white px-4 text-sm font-semibold text-alerte`,
};
export const input =
  "h-12 w-full rounded-xl border border-trait bg-white px-3.5 text-base text-bleu aria-invalid:border-alerte";
export const label = "text-sm font-semibold";
export const textLink = "underline underline-offset-2 hover:text-action";
export const quiet =
  "py-2.5 text-sm font-medium text-ardoise underline underline-offset-2 transition-colors hover:text-bleu disabled:opacity-60";
export const h2 = "mb-3 font-titre text-xl font-semibold";
export const h1 = "font-titre text-[clamp(24px,3vw,32px)] font-bold";
export const cardBox = "rounded-2xl border border-brume bg-white transition-colors hover:border-action";
export const chip = "rounded-lg px-2 py-1 text-xs font-semibold";
export const productGrid = "grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-3.5";
export const shopGrid = "grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3.5";

export function Logo({ white, width, height }: { white?: boolean; width: number; height: number }) {
  return (
    <Image
      src={white ? "/brand/gapin-horizontal-blanc.png" : "/brand/gapin-horizontal-couleur.png"}
      alt="Gapin"
      width={width}
      height={height}
      preload={!white}
    />
  );
}

export function Crumbs({ items, current }: { items?: { href: string; name: string }[]; current: string }) {
  return (
    <nav aria-label="Fil d’Ariane" className="mt-4 mb-3.5 text-[13px] text-ardoise">
      {[{ href: "/", name: t.home }, ...(items ?? [])].map((i) => (
        <span key={i.href}>
          <Link href={i.href} className="text-bleu underline">
            {i.name}
          </Link>{" "}
          ›{" "}
        </span>
      ))}
      {current}
    </nav>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col items-start gap-3 rounded-2xl bg-nuage p-6 leading-normal">{children}</div>;
}

export function Alert({ error, info }: { error?: string; info?: string }) {
  return (
    <p role="alert" className={`text-sm empty:hidden ${error ? "text-alerte" : "text-sapin"}`}>
      {error ?? info}
    </p>
  );
}

/** Page simple centrée : introuvable, erreur, information. */
export function Screen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div data-centre className="mx-auto my-12 flex w-full max-w-[520px] flex-col items-center gap-3 text-center">
      <h1 className="font-titre text-[26px] font-bold">{title}</h1>
      {children}
    </div>
  );
}
