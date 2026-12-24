"use client";

import { useState } from "react";
import { chooseCountry } from "@/app/actions/client";
import { t } from "@/i18n";
import { Globe } from "./icons";

export function CountryMenu({
  current,
  countries,
  className,
}: {
  current: { code: string; name: string };
  countries: { code: string; name: string; label: string }[];
  className: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={t.header.country}
        className={className}
      >
        <Globe size={16} />
        {current.name}
      </button>
      {open && (
        <form action={chooseCountry} className="apparait order-6 flex w-full flex-wrap gap-2">
          {countries.map((c) => (
            <button
              key={c.code}
              name="country"
              value={c.code}
              aria-pressed={c.code === current.code}
              className="h-10 rounded-full bg-nuage px-3.5 text-sm font-medium aria-pressed:bg-bleu aria-pressed:text-white"
            >
              {c.label}
            </button>
          ))}
        </form>
      )}
    </>
  );
}
