import Link from "next/link";
import { Suspense } from "react";
import { t } from "@/i18n";
import { contactLinks } from "@/lib/contact";
import { getSession } from "@/server/session";
import { InstallLink } from "./install-app";
import { SwitchSpace } from "./switch-space";
import { Logo } from "./ui";

const columns = [
  {
    title: t.footer.buy,
    links: [
      ["/", t.footer.home],
      ["/recherche", t.footer.products],
      ["/bienvenue", t.footer.settings],
    ],
  },
  {
    title: t.footer.account,
    links: [
      ["/vendre", t.header.sell],
      ["/connexion", t.header.login],
      ["/mon-espace", t.header.space],
    ],
  },
  {
    title: t.footer.info,
    links: [
      ["/infos/aide", t.footer.help],
      ["/infos/conditions", t.footer.terms],
      ["/infos/confidentialite", t.footer.privacy],
      ["/infos/regles-vendeurs", t.footer.sellerRules],
      ["/infos/cookies", t.footer.cookies],
      ["/infos/mentions-legales", t.footer.legal],
      ...contactLinks,
    ],
  },
];

const sellerColumns = [
  {
    title: t.header.myShop,
    links: [
      ["/ma-boutique", t.seller.tabs.home],
      ["/ma-boutique/produits", t.seller.tabs.products],
      ["/ma-boutique/avis", t.seller.tabs.reviews],
      ["/ma-boutique/profil", t.seller.tabs.profile],
    ],
  },
  {
    title: t.footer.account,
    links: [
      ["/ma-boutique/notifications", t.seller.tabs.notifications],
      ["/ma-boutique/compte", t.seller.tabs.account],
      ["client", t.header.switchTo.client],
    ],
  },
  columns[2],
];

export function Footer() {
  return (
    <Suspense fallback={<Foot columns={[columns[0], columns[2]]} />}>
      <BySpace />
    </Suspense>
  );
}

async function BySpace() {
  return <Foot columns={(await getSession())?.space === "seller" ? sellerColumns : columns} />;
}

function Foot({ columns }: { columns: { title: string; links: string[][] }[] }) {
  return (
    <footer className="mt-auto bg-bleu text-brume">
      {/* Rappel de l'auvent rayé de l'étal */}
      <div
        aria-hidden="true"
        className="h-1.5 bg-[repeating-linear-gradient(90deg,var(--color-vert)_0_28px,var(--color-orange)_28px_56px)]"
      />
      <div className="mx-auto max-w-[1240px] px-5 pt-7 pb-5 md:pt-9 md:pb-6">
        <div className="grid grid-cols-2 gap-x-5 gap-y-5 md:grid-cols-3 md:gap-y-8 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 flex flex-col items-start gap-2 md:col-span-3 md:gap-3 lg:col-span-1 lg:max-w-[340px]">
            <Logo white width={120} height={39} />
            <p className="font-titre text-lg leading-snug font-semibold text-white">{t.footer.tagline}</p>
            <p className="text-sm leading-relaxed">{t.footer.safety}</p>
            <InstallLink />
          </div>
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title} className="last:max-md:col-span-2">
              <h2 className="font-titre text-sm font-semibold text-white">{column.title}</h2>
              <ul className={column.title === t.footer.info ? "max-md:flex max-md:flex-wrap max-md:gap-x-5" : ""}>
                {column.links.map(([href, name]) => (
                  <li key={href}>
                    {href === "client" ? (
                      <SwitchSpace to="client" className="inline-flex min-h-10 items-center text-sm hover:underline" />
                    ) : (
                      <Link href={href} className="inline-flex min-h-10 items-center text-sm hover:underline">
                        {name}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-white/15 pt-4 text-[13px] md:mt-8 md:pt-5">
          <p>{t.slogan}</p>
          <p>{t.footer.idea}</p>
        </div>
      </div>
    </footer>
  );
}
