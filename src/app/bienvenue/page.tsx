import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { chooseCountry } from "@/app/actions/client";
import { Footer } from "@/components/footer";
import { btn, Logo } from "@/components/ui";
import { LANGUAGES, t } from "@/i18n";
import { currentCountry } from "@/lib/country";

export const metadata: Metadata = { title: "Bienvenue – Gapin", robots: { index: false } };

const choice =
  "flex min-h-[52px] items-center justify-between rounded-[14px] border-2 border-brume bg-white px-4 text-[15px] font-medium transition-colors has-checked:border-bleu has-disabled:text-ardoise has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-orange";
const note = "text-[13px] font-normal text-ardoise";
const legend = "mb-4 font-titre text-base font-semibold";

async function Countries() {
  const { country, all } = await currentCountry();
  // Pays deviné par l'hébergeur (Vercel : x-vercel-ip-country), jamais imposé
  const header = process.env.TRUSTED_COUNTRY_HEADER;
  const seen = header ? (await headers()).get(header) : null;
  const found = all.find((c) => c.code === seen);
  return all.map((c) => (
    <label key={c.code} className={choice}>
      <input
        type="radio"
        name="country"
        value={c.code}
        defaultChecked={c.code === (found ?? country).code}
        className="sr-only"
      />
      {c.name}
      {c.code === found?.code && <span className={note}>{t.welcome.guessed}</span>}
    </label>
  ));
}

export default function Page() {
  return (
    <>
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-5 pb-10">
        <form action={chooseCountry} className="mx-auto my-10 flex w-full max-w-[520px] flex-col gap-[22px]">
          <Logo width={147} height={48} />
          <div>
            <h1 className="font-titre text-3xl leading-[1.2] font-bold">{t.welcome.title}</h1>
            <p className="mt-2 leading-normal text-ardoise">{t.welcome.intro}</p>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className={legend}>{t.welcome.language}</legend>
            {LANGUAGES.map((l) => (
              <label key={l.code} className={choice}>
                <input
                  type="radio"
                  name="language"
                  value={l.code}
                  defaultChecked={l.open}
                  disabled={!l.open}
                  className="sr-only"
                />
                {l.name}
                {!l.open && <span className={note}>{t.welcome.soon}</span>}
              </label>
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className={legend}>{t.welcome.country}</legend>
            <Suspense fallback={<span className="attente h-[232px] rounded-[14px]" />}>
              <Countries />
            </Suspense>
          </fieldset>
          <button className={btn.contact}>{t.welcome.start}</button>
        </form>
      </main>
      <Footer />
    </>
  );
}
