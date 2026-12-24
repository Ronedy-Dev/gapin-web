import Link from "next/link";
import { t } from "@/i18n";
import { shortDate } from "@/lib/format";
import { MarkRead } from "./mark-read";
import { Notice, textLink } from "./ui";

/** Page à ouvrir quand la notification n'en désigne pas. */
const LINKS: Record<string, string> = {
  follower: "/ma-boutique",
  review: "/ma-boutique/avis",
  verification: "/ma-boutique",
  moderation: "/ma-boutique",
};

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export function NotificationList({ list }: { list: Notification[] }) {
  if (!list.length) return <Notice>{t.space.noNotifications}</Notice>;
  return (
    <>
      <MarkRead />
      <ul className="flex flex-col divide-y divide-brume overflow-hidden rounded-2xl border border-brume">
        {list.map((n) => {
          const href = n.link ?? LINKS[n.kind];
          return (
            <li key={n.id} className={`px-4 py-3.5 text-sm leading-normal break-words ${n.read_at ? "" : "bg-menthe"}`}>
              <p className="text-[15px] font-semibold">
                {!n.read_at && <span className="mr-1.5 text-sapin">{t.space.unread} ·</span>}
                {n.title}
              </p>
              {n.body && <p>{n.body}</p>}
              <p className="text-ardoise">
                {shortDate(n.created_at)}
                {href && (
                  <>
                    {" · "}
                    <Link href={href} className={textLink}>
                      {t.space.open}
                    </Link>
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
