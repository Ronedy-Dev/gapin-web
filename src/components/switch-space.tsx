import { switchSpace } from "@/app/actions/login";
import { t } from "@/i18n";
import type { Space } from "@/lib/space";

/** Passe d'un espace à l'autre sans nouveau code. Un formulaire, jamais un lien : un autre site ne peut pas le déclencher. */
export function SwitchSpace({ to, className, label }: { to: Space; className: string; label?: string }) {
  return (
    <form action={switchSpace.bind(null, to)} className="flex">
      <button className={className}>{label ?? t.header.switchTo[to]}</button>
    </form>
  );
}
