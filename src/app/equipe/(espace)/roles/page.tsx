import { notFound } from "next/navigation";
import { RoleForm } from "@/components/equipe/admin-forms";
import { cardBox, h1, h2 } from "@/components/ui";
import { equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

const t = equipe.roles;

export default async function Page() {
  const { supabase, staff } = await requireStaff();
  if (!staff.is_super) notFound();
  const roles = await supabase.rpc("list_roles");
  if (roles.error) throw new Error("roles_unavailable");
  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className={`${h1} mb-2`}>{t.title}</h1>
        <p className="mb-4 text-ardoise">{t.intro}</p>
        <ul className="flex flex-col gap-3">
          {roles.data
            .filter((r) => !r.is_super)
            .map((r) => (
              <li key={r.id} className={`${cardBox} p-4`}>
                <p className="font-titre font-semibold">{r.name}</p>
                <p className="text-sm text-ardoise">
                  {t.members(r.members)} · {t.count(r.permissions.length)}
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm font-semibold underline">{t.manage}</summary>
                  <div className="mt-3">
                    <RoleForm id={r.id} name={r.name} granted={r.permissions} />
                  </div>
                </details>
              </li>
            ))}
        </ul>
      </section>
      <section>
        <h2 className={h2}>{t.add}</h2>
        {/* La clé vide le formulaire après une création */}
        <RoleForm key={roles.data.length} />
      </section>
    </div>
  );
}
