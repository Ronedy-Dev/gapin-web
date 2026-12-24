import { notFound } from "next/navigation";
import { InviteForm, MemberForm } from "@/components/equipe/member-forms";
import { cardBox, chip, h1, h2 } from "@/components/ui";
import { equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

const t = equipe.members;

export default async function Page() {
  const { supabase, staff } = await requireStaff();
  if (!staff.permissions.includes("team")) notFound();
  const [members, roles, me] = await Promise.all([
    supabase.rpc("list_staff"),
    supabase.rpc("list_roles"),
    supabase.auth.getUser(),
  ]);
  if (members.error || roles.error) throw new Error("team_unavailable");
  const countries = staff.countries.map((c) => ({ id: c.code, name: c.name }));
  // Seul un super admin peut en nommer un autre ; la base le vérifie aussi
  const choices = roles.data.filter((r) => staff.is_super || !r.is_super).map((r) => ({ id: r.id, name: r.name }));
  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className={`${h1} mb-4`}>{t.title}</h1>
        <ul className="flex flex-col gap-3">
          {members.data.map((m) => (
            <li key={m.user_id} className={`${cardBox} p-4`}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-titre font-semibold">{m.full_name}</p>
                <span className={`${chip} bg-brume`}>{t.states[m.status]}</span>
                {m.user_id === me.data.user?.id && <span className={`${chip} bg-menthe`}>{t.you}</span>}
              </div>
              <p className="text-sm break-all text-ardoise">
                {m.email} · {m.role}
                {m.countries.length > 0 && ` · ${m.countries.join(", ")}`}
              </p>
              {m.user_id !== me.data.user?.id && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm font-semibold underline">{t.manage}</summary>
                  <MemberForm
                    user={m.user_id}
                    role={m.role_id}
                    status={m.status}
                    checked={m.countries}
                    roles={choices}
                    countries={countries}
                  />
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className={h2}>{t.invite}</h2>
        <InviteForm roles={choices} countries={countries} />
      </section>
    </div>
  );
}
