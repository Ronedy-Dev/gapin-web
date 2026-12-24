import Link from "next/link";
import { t } from "@/i18n";
import { btn, Notice } from "./ui";

export function PreviewBanner({ verified, publicHref }: { verified: boolean; publicHref: string }) {
  const p = t.seller.preview;
  return (
    <div className="my-4">
      <Notice>
        <div className="flex flex-col items-start gap-2">
          <p className="font-semibold">{p.title}</p>
          <p>{verified ? p.live : p.hidden}</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/ma-boutique" className={btn.navy}>
              {p.back}
            </Link>
            {verified && (
              <Link href={publicHref} className={btn.outline}>
                {p.publicPage}
              </Link>
            )}
          </div>
        </div>
      </Notice>
    </div>
  );
}
