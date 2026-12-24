"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { btn, input, label } from "./ui";

/** Adresse et position GPS. La position n'est demandée au navigateur qu'au clic. */
export function LocationFields({ address, position }: { address: string; position: string }) {
  const [value, setValue] = useState(position);
  const [state, setState] = useState<"idle" | "searching" | "refused" | "failed">("idle");
  const l = t.seller.location;
  const locate = () => {
    if (!navigator.geolocation) return setState("failed");
    setState("searching");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setValue(`${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`);
        setState("idle");
      },
      (error) => setState(error.code === error.PERMISSION_DENIED ? "refused" : "failed"),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  };
  return (
    <>
      <label className={`${label} flex flex-col gap-1.5`}>
        {l.address}
        <textarea name="address" rows={2} maxLength={300} defaultValue={address} className={`${input} h-auto py-2.5`} />
      </label>
      <input type="hidden" name="position" value={value} />
      <div className="flex flex-col items-start gap-2">
        <p className={label}>{l.position}</p>
        <p role="status" className="text-sm leading-normal">
          {state !== "idle" ? l[state] : value ? l.current(value) : l.none}
          {state === "idle" && value !== position && ` ${l.unsaved}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={locate} disabled={state === "searching"} className={btn.outline}>
            {l.locate}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                setValue("");
                setState("idle");
              }}
              className="h-11 px-3 text-sm font-semibold underline"
            >
              {l.clear}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
