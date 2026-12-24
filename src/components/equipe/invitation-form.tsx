"use client";

import { useActionState, useEffect, useState } from "react";
import { acceptLink, type Accepted } from "@/app/actions/equipe";
import { equipe } from "@/i18n/equipe";
import { Alert, btn, input, label } from "../ui";

const t = equipe.invitation;

export function InvitationForm() {
  const [state, action, pending] = useActionState(acceptLink, {} as Accepted);
  const [link, setLink] = useState("");
  // Le secret du lien est lu puis retiré de la barre d'adresse et de l'historique
  useEffect(() => {
    const hash = location.hash.slice(1);
    if (!hash) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'ancre n'existe que dans le navigateur
    setLink(hash);
    history.replaceState(null, "", location.pathname);
  }, []);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex w-full flex-col gap-4">
      <h1 className="font-titre text-[26px] font-bold">{t.title}</h1>
      <p className="leading-normal text-ardoise">{t.intro}</p>
      <input type="hidden" name="link" value={link} />
      {(["password", "confirm"] as const).map((name) => (
        <label key={name} className={`flex flex-col gap-1.5 ${label}`}>
          {t[name]}
          <input
            name={name}
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={72}
            required
            className={input}
          />
        </label>
      ))}
      <Alert error={state.error} />
      <button disabled={pending || !link} className={btn.primary}>
        {t.save}
      </button>
    </form>
  );
}
