import Link from "next/link";
import { teamLogout } from "@/app/actions/equipe";
import { quiet, textLink } from "@/components/ui";
import { equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

export default async function Layout({ children }: LayoutProps<"/equipe">) {
  const { staff } = await requireStaff();
  return (
    <>
      <header className="border-b border-brume">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-x-4 px-5 py-2">
          <Link href="/equipe" prefetch={false} className="py-2 font-titre text-lg font-bold">
            {equipe.title}
          </Link>
          <div className="flex items-center gap-4">
            <span className="text-sm text-ardoise">
              {staff.name} · {staff.role}
            </span>
            <form action={teamLogout}>
              <button className={quiet}>{equipe.logout}</button>
            </form>
          </div>
        </div>
        <nav className="mx-auto flex max-w-[1100px] flex-wrap gap-x-5 gap-y-2 px-5 pb-2 text-sm font-semibold">
          <Link href="/equipe" prefetch={false} className={textLink}>
            {equipe.nav.queue}
          </Link>
          {staff.permissions.includes("reports") && (
            <Link href="/equipe/signalements" prefetch={false} className={textLink}>
              {equipe.nav.reports}
            </Link>
          )}
          {staff.permissions.includes("team") && (
            <Link href="/equipe/membres" prefetch={false} className={textLink}>
              {equipe.nav.members}
            </Link>
          )}
          {["dashboard", "stats"].some((p) => staff.permissions.includes(p)) && (
            <Link href="/equipe/statistiques" prefetch={false} className={textLink}>
              {equipe.nav.stats}
            </Link>
          )}
          {staff.is_super && (
            <>
              <Link href="/equipe/roles" prefetch={false} className={textLink}>
                {equipe.nav.roles}
              </Link>
              <Link href="/equipe/reglages" prefetch={false} className={textLink}>
                {equipe.nav.settings}
              </Link>
            </>
          )}
          <Link href="/equipe/securite" prefetch={false} className={textLink}>
            {equipe.nav.security}
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1100px] flex-1 px-5 py-6">{children}</main>
    </>
  );
}
