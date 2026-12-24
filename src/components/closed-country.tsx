import { chooseCountry } from "@/app/actions/client";
import { t } from "@/i18n";
import { inCountry } from "@/lib/format";
import type { Country } from "@/server/catalog";
import { btn, Screen } from "./ui";

export function ClosedCountry({ country, open }: { country: Country; open: Country }) {
  return (
    <Screen title={t.closedCountry.title(inCountry(country.code, country.name))}>
      <p className="leading-normal text-ardoise">{t.closedCountry.text}</p>
      <form action={chooseCountry}>
        <button name="country" value={open.code} className={`${btn.navy} h-12 text-[15px]`}>
          {t.closedCountry.back(inCountry(open.code, open.name))}
        </button>
      </form>
    </Screen>
  );
}
