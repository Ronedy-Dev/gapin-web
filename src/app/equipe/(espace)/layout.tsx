import Link from "next/link";
import { teamLogout } from "@/app/actions/equipe";
import { quiet } from "@/components/ui";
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
      </header>
      <main className="mx-auto w-full max-w-[1100px] flex-1 px-5 py-6">{children}</main>
    </>
  );
}
