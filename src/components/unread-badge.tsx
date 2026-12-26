import { t } from "@/i18n";

/** Pastille des notifications non lues : le chiffre pour l'œil, la phrase pour les lecteurs d'écran. */
export function UnreadBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="ml-1 inline-flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-action px-1.5 text-xs font-semibold text-white">
      <span aria-hidden="true">{count > 9 ? "9+" : count}</span>
      <span className="sr-only">{t.header.unread(count)}</span>
    </span>
  );
}
