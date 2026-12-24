"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type TurnstileApi = {
  render(el: HTMLElement, options: { sitekey: string; language: string; size: "flexible" }): string;
  reset(id: string): void;
  remove(id: string): void;
};
const api = () => (window as unknown as { turnstile: TurnstileApi }).turnstile;

/**
 * Anti-robot Cloudflare, dessiné à chaque apparition du formulaire. Le dessin automatique du script ne passe
 * qu'une fois : sans cela, la case manque quand on rouvre la fenêtre de connexion ou change d'adresse.
 * `resetOn` : un jeton ne sert qu'une fois, en demander un neuf quand cette valeur change.
 */
export function TurnstileWidget({ siteKey, resetOn }: { siteKey: string; resetOn: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ready || !box.current) return;
    const id = api().render(box.current, { sitekey: siteKey, language: "fr", size: "flexible" });
    widget.current = id;
    return () => {
      widget.current = undefined;
      api().remove(id);
    };
  }, [ready, siteKey]);

  useEffect(() => {
    if (widget.current) api().reset(widget.current);
  }, [resetOn]);

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
      />
      <div ref={box} />
    </>
  );
}
