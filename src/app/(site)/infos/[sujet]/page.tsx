import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Crumbs, h1 } from "@/components/ui";
import { t } from "@/i18n";
import { infos } from "@/i18n/infos.fr";
import { contactLinks } from "@/lib/contact";

type Props = PageProps<"/infos/[sujet]">;
export const generateStaticParams = () => Object.keys(infos).map((sujet) => ({ sujet }));

const read = async (params: Props["params"]) => {
  const { sujet } = await params;
  return Object.hasOwn(infos, sujet) ? infos[sujet] : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await read(params);
  return { title: `${page?.title ?? "Gapin"} – Gapin`, robots: page?.draft ? { index: false } : undefined };
}

export default async function Page({ params }: Props) {
  const page = await read(params);
  if (!page) notFound();
  return (
    <>
      <Crumbs current={page.title} />
      <h1 className={`${h1} mb-5`}>{page.title}</h1>
      <div className="flex max-w-[640px] flex-col gap-5">
        {page.parts.map((p) => (
          <section key={p.title}>
            <h2 className="mb-1 font-titre text-lg font-semibold">{p.title}</h2>
            <p className="leading-normal">{p.text}</p>
          </section>
        ))}
        {(page === infos.aide || page === infos["mentions-legales"]) && contactLinks.length > 0 && (
          <section>
            <h2 className="mb-1 font-titre text-lg font-semibold">{t.contactUs}</h2>
            {contactLinks.map(([href, name]) => (
              <p key={href}>
                <a href={href} className="underline">
                  {name}
                </a>
              </p>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
