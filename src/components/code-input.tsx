import { input } from "./ui";

/** Champ du code à 6 chiffres : clavier numérique et remplissage automatique par le téléphone. */
export function CodeInput(props: React.ComponentPropsWithRef<"input">) {
  return (
    <input
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="\d{6}"
      maxLength={6}
      className={`${input} font-titre text-[22px] font-semibold tracking-[0.2em]`}
      {...props}
    />
  );
}
