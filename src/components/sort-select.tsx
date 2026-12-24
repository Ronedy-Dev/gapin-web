"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { t } from "@/i18n";
import { input } from "./ui";

type Sort = "recent" | "price_asc" | "price_desc";

export function SortSelect({ value, links }: { value: Sort; links: Record<Sort, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="ml-auto flex items-center gap-2 text-sm font-medium">
      {t.results.sort}
      <select
        defaultValue={value}
        key={value}
        disabled={pending}
        onChange={(e) => start(() => router.replace(links[e.target.value as Sort], { scroll: false }))}
        className={`${input} h-10 w-auto`}
      >
        <option value="recent">{t.results.recent}</option>
        <option value="price_asc">{t.results.asc}</option>
        <option value="price_desc">{t.results.desc}</option>
      </select>
    </label>
  );
}
