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
  // Retient le pays d'ouverture : la liste se referme d'elle-même quand le pays change
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === current.code;
  return (
    <div onKeyDown={(e) => e.key === "Escape" && setOpenFor(null)}>
      <button
        type="button"
        onClick={() => setOpenFor(open ? null : current.code)}
        aria-expanded={open}
        title={t.header.country}
        className={className}
      >
        <Globe size={16} />
        <span aria-hidden="true" className="lg:hidden">
          {current.code}
        </span>
        <span className="max-lg:sr-only">{current.name}</span>
      </button>
      {open && (
        <form
          action={chooseCountry}
          className="apparait absolute inset-x-0 top-full z-10 flex flex-wrap gap-2 rounded-b-2xl border border-brume bg-white p-3"
        >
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
    </div>
  );
}
