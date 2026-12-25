"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { errorText, t } from "@/i18n";
import { compress } from "./compress";
import { ConsentCheck } from "./consent";
import { useApp } from "./providers";
import { Alert, btn, input, label } from "./ui";

/** Envoi à la même route que les futures applis : les images sont chiffrées par le serveur, jamais publiées. */
export function IdentityForm({ types, consentVersion }: { types: string[]; consentVersion: string }) {
  const router = useRouter();
  const { toast } = useApp();
  const [type, setType] = useState(types[0]);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const v = t.seller.verification;
  const sides = type === "passport" ? (["front", "selfie"] as const) : (["front", "back", "selfie"] as const);

  return (
    <form
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        const element = e.currentTarget;
        const form = new FormData(element);
        form.set("consent", consentVersion); // la case est obligatoire : on envoie la version acceptée
        start(async () => {
          setError(undefined);
          try {
            for (const side of sides) {
              const file = form.get(side);
              if (!(file instanceof File) || !file.size) return setError(v.missing);
              form.set(side, await compress(file, 1600), `${side}.jpg`);
            }
          } catch {
            return setError(errorText("unsupported_image"));
          }
          const response = await fetch("/api/shops/me/identity", { method: "POST", body: form }).catch(() => null);
          if (!response?.ok) {
            const code = (await response?.json().catch(() => null))?.error;
            return setError(errorText(code === "already_exists" ? "already_sent" : code));
          }
          element.reset(); // le numéro de la pièce ne reste pas dans la page gardée en mémoire
          toast(v.sent);
          router.push("/ma-boutique");
          router.refresh();
        });
      }}
      className="flex flex-col gap-4"
    >
      <label className={`${label} flex flex-col gap-1.5`}>
        {v.type}
        <select name="idType" value={type} onChange={(e) => setType(e.target.value)} className={input}>
          {types.map((x) => (
            <option key={x} value={x}>
              {v.types[x] ?? x}
            </option>
          ))}
        </select>
      </label>
      <label className={`${label} flex flex-col gap-1.5`}>
        {v.number}
        <input
          name="idNumber"
          required
          minLength={4}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          className={input}
        />
      </label>
      <label className={`${label} flex flex-col gap-1.5`}>
        {v.expiry}
        <input name="expiry" type="date" className={input} />
      </label>
      {sides.map((side) => (
        <label key={side} className={`${label} flex flex-col gap-1.5`}>
          {v[side]}
          {/* « capture » ouvre l'appareil photo sur téléphone ; la vérification humaine reste le vrai contrôle */}
          <input
            name={side}
            type="file"
            accept="image/*"
            capture={side === "selfie" ? "user" : "environment"}
            required
            className="text-sm font-normal file:mr-3 file:h-11 file:rounded-full file:border-2 file:border-bleu file:bg-white file:px-4 file:font-semibold file:text-bleu"
          />
        </label>
      ))}
      <section aria-labelledby="accord-piece" className="rounded-2xl bg-nuage p-4 text-sm leading-normal">
        <h2 id="accord-piece" className="mb-2 font-titre text-base font-semibold">
          {t.consent.identity.title}
        </h2>
        <dl className="mb-3 flex flex-col gap-1.5">
          {t.consent.identity.points.map(([question, answer]) => (
            <div key={question}>
              <dt className="inline font-semibold">{question} </dt>
              <dd className="inline">{answer}</dd>
            </div>
          ))}
        </dl>
        <ConsentCheck name="consent">{t.consent.identity.agree}</ConsentCheck>
      </section>
      <Alert error={error} />
      <button disabled={pending} className={btn.primary}>
        {pending ? t.seller.sending : v.send}
      </button>
    </form>
  );
}
